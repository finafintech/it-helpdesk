import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { resolve, sep } from 'node:path';
import { config } from '../config';
import { DatabaseService } from '../database/database.module';
import { AttachmentsService } from '../attachments/attachments.service';
import { MailService } from '../mail/mail.service';
import { parse } from '../common/validate';
import {
  canTransition,
  PRIORITIES,
  type Environment,
  type Priority,
  type Project,
  type Status,
} from '../issues/issue.types';
import { generateShareToken, hashShareToken } from './share.tokens';
import { decryptShareToken, encryptShareToken } from './share.crypto';
import type { AuthUser } from '../users/user.types';

const intakeCreateSchema = z.object({
  requesterId: z.number().int().positive(),
  subject: z.string().trim().min(5).max(200),
  categoryId: z.number().int().positive(),
  priority: z.enum(PRIORITIES),
  environment: z.string().trim().min(1).max(80),
  project: z.string().trim().min(1).max(80),
});

const intakeSubmitSchema = z.object({
  subject: z.string().trim().min(5).max(200),
  description: z.string().trim().min(10).max(10000),
  categoryId: z.coerce.number().int().positive(),
  priority: z.enum(PRIORITIES),
  environment: z.string().trim().min(1).max(80),
  project: z.string().trim().min(1).max(80),
});

const noteSchema = z.object({
  authorName: z.string().trim().min(2).max(80),
  body: z.string().trim().min(2).max(2000),
});

const vendorStatusSchema = z.object({
  status: z.enum(['in_review', 'in_progress', 'resolved']),
});

interface ResolvedTicket {
  link_id: number;
  issue_id: number;
  reference: string;
  subject: string;
  description: string;
  status: Status;
  priority: Priority;
  environment: Environment;
  environment_name: string;
  project: Project;
  project_name: string;
  category_id: number;
  category_name: string;
  requester_name: string;
  created_at: string;
  updated_at: string;
  vendor_enabled: boolean;
  used_at: string | null;
}

interface LinkRow {
  id: number;
  expires_at: string;
  vendor_enabled: boolean;
  token_encrypted: string | null;
}

const RESOLVE_SQL = `
  SELECT sl.id AS link_id, sl.vendor_enabled, sl.used_at,
         i.id AS issue_id,
         'ISS-' || lpad(i.id::text, 6, '0') AS reference,
         i.subject, i.description, i.status, i.priority, i.environment,
         COALESCE(e.name, i.environment) AS environment_name, i.project, p.name AS project_name,
         i.category_id, c.name AS category_name,
         u.name AS requester_name, i.created_at, i.updated_at
  FROM share_links sl
  JOIN issues i ON i.id = sl.issue_id
  JOIN projects p ON p.key = i.project
  JOIN categories c ON c.id = i.category_id
  LEFT JOIN project_environments e ON e.project = i.project AND e.key = i.environment
  JOIN users u ON u.id = i.requester_id
  WHERE sl.token_hash = $1
    AND sl.revoked_at IS NULL AND sl.expires_at > now()
  LIMIT 1`;

@Injectable()
export class ShareService {
  constructor(
    private readonly db: DatabaseService,
    private readonly attachments: AttachmentsService,
    private readonly mail: MailService,
  ) {}

  async createIntake(actor: AuthUser, body: unknown) {
    const input = parse(intakeCreateSchema, body);

    const requester = await this.db.query<{ id: number; name: string }>(
      "SELECT id, name FROM users WHERE id = $1 AND role = 'requester' AND is_active = true",
      [input.requesterId],
    );
    if (!requester.rows[0]) throw new BadRequestException('Choose an active requester');

    const category = await this.db.query<{ id: number }>(
      'SELECT id FROM categories WHERE id = $1 AND project = $2 AND is_active = true',
      [input.categoryId, input.project],
    );
    if (!category.rows[0]) throw new BadRequestException('Category is invalid, inactive, or belongs to another project');
    await this.assertActiveEnvironment(input.environment, input.project);

    const issueId = await this.db.transaction(async (client) => {
      const issue = await client.query<{ id: number }>(
        `INSERT INTO issues
           (subject, description, category_id, priority, environment, project, requester_id, status)
         VALUES ($1, '', $2, $3, $4, $5, $6, 'draft')
         RETURNING id`,
        [
          input.subject,
          category.rows[0].id,
          input.priority,
          input.environment,
          input.project,
          input.requesterId,
        ],
      );
      const id = issue.rows[0].id;
      await client.query(
        `INSERT INTO issue_history (issue_id, actor_id, action) VALUES ($1, $2, 'intake_created')`,
        [id, actor.id],
      );
      return id;
    });

    const link = await this.linkFor(issueId, actor, false);
    return { issueId, path: link.path, expiresAt: link.expiresAt };
  }

  // Draft ticket -> requester link. Submitted ticket -> vendor-enabled link.
  async createShareLink(issueId: number, actor: AuthUser, forceNew = false) {
    return this.linkFor(issueId, actor, false, forceNew);
  }

  async enableVendorAccess(issueId: number, actor: AuthUser) {
    return this.linkFor(issueId, actor, true);
  }

  async getTicket(token: string) {
    const ticket = await this.resolve(token);

    if (ticket.status === 'draft') {
      const [categories, attachments, environments] = await Promise.all([
        this.db.query<{ id: number; name: string }>(
          'SELECT id, name FROM categories WHERE project = $1 AND is_active = true ORDER BY name',
          [ticket.project],
        ),
        this.db.query(
          `SELECT id, filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", created_at AS "createdAt"
           FROM attachments WHERE issue_id = $1 ORDER BY created_at`,
          [ticket.issue_id],
        ),
        this.db.query<{ key: string; name: string }>(
          'SELECT key, name FROM project_environments WHERE project = $1 AND is_active = true ORDER BY name',
          [ticket.project],
        ),
      ]);
      return {
        stage: 'intake',
        reference: ticket.reference,
        subject: ticket.subject,
        description: ticket.description,
        categoryId: ticket.category_id,
        priority: ticket.priority,
        environment: ticket.environment,
        project: ticket.project,
        projectName: ticket.project_name,
        requesterName: ticket.requester_name,
        categories: categories.rows,
        environments: environments.rows,
        attachments: attachments.rows,
      };
    }

    if (!ticket.vendor_enabled) {
      return {
        stage: 'waiting',
        reference: ticket.reference,
        subject: ticket.subject,
        requesterName: ticket.requester_name,
        submittedAt: ticket.updated_at,
      };
    }

    const [attachments, comments] = await Promise.all([
      this.db.query(
        `SELECT id, filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", created_at AS "createdAt"
         FROM attachments WHERE issue_id = $1 ORDER BY created_at`,
        [ticket.issue_id],
      ),
      this.db.query(
        `SELECT id, author_name AS "authorName", body, created_at AS "createdAt"
         FROM issue_comments WHERE issue_id = $1 ORDER BY created_at`,
        [ticket.issue_id],
      ),
    ]);

    return {
      stage: 'vendor',
      reference: ticket.reference,
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      environment: ticket.environment,
      environmentName: ticket.environment_name,
      project: ticket.project,
        projectName: ticket.project_name,
      categoryName: ticket.category_name,
      requesterName: ticket.requester_name,
      createdAt: ticket.created_at,
      updatedAt: ticket.updated_at,
      attachments: attachments.rows,
      comments: comments.rows,
      allowedStatuses: this.allowedVendorStatuses(ticket.status),
    };
  }

  async submitIntake(token: string, body: unknown) {
    const input = parse(intakeSubmitSchema, body);
    const ticket = await this.resolve(token);
    if (ticket.status !== 'draft') throw new GoneException('This ticket has already been submitted');
    if (input.project !== ticket.project) throw new BadRequestException('The project must match this requester link');

    const category = await this.db.query(
      'SELECT 1 FROM categories WHERE id = $1 AND project = $2 AND is_active = true',
      [input.categoryId, input.project],
    );
    if (!category.rows.length) throw new BadRequestException('Category is invalid, inactive, or belongs to another project');
    await this.assertActiveEnvironment(input.environment, input.project);

    await this.db.transaction(async (client) => {
      const updated = await client.query(
        `UPDATE issues SET
           subject = $2, description = $3, category_id = $4, priority = $5,
           environment = $6, project = $7, status = 'submitted', updated_at = now()
         WHERE id = $1 AND status = 'draft'
         RETURNING id`,
        [
          ticket.issue_id,
          input.subject,
          input.description,
          input.categoryId,
          input.priority,
          input.environment,
          input.project,
        ],
      );
      if (!updated.rows.length) throw new GoneException('This ticket has already been submitted');

      await client.query(`UPDATE share_links SET used_at = now() WHERE id = $1`, [ticket.link_id]);
      await client.query(
        `INSERT INTO issue_history (issue_id, action) VALUES ($1, 'submitted_via_link')`,
        [ticket.issue_id],
      );
    });

    void this.mail.ticketCreated(ticket.issue_id);
    return { stage: 'waiting', reference: ticket.reference };
  }

  async addVendorNote(token: string, body: unknown) {
    const input = parse(noteSchema, body);
    const ticket = await this.resolve(token);
    this.assertVendorAccess(ticket);

    const { rows } = await this.db.query(
      `INSERT INTO issue_comments (issue_id, author_name, body, source)
       VALUES ($1, $2, $3, 'vendor')
       RETURNING id, author_name AS "authorName", body, created_at AS "createdAt"`,
      [ticket.issue_id, input.authorName, input.body],
    );
    return rows[0];
  }

  async updateVendorStatus(token: string, body: unknown) {
    const input = parse(vendorStatusSchema, body);
    const ticket = await this.resolve(token);
    this.assertVendorAccess(ticket);

    const target = input.status as Status;
    if (ticket.status === 'resolved' || ticket.status === 'closed' || ticket.status === 'cancelled') {
      throw new BadRequestException('This ticket is already resolved and cannot be updated by the vendor');
    }
    if (!canTransition(ticket.status, target)) {
      throw new BadRequestException(`Cannot move this ticket from ${ticket.status} to ${target}`);
    }

    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE issues SET status = $2,
           resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE resolved_at END,
           updated_at = now()
         WHERE id = $1`,
        [ticket.issue_id, target],
      );
      await client.query(
        `INSERT INTO issue_history (issue_id, action, field, from_value, to_value)
         VALUES ($1, 'vendor_status_changed', 'status', $2, $3)`,
        [ticket.issue_id, ticket.status, target],
      );
    });

    if (target === 'resolved') void this.mail.ticketStatus(ticket.issue_id);
    return { status: target };
  }

  async addIntakeAttachments(token: string, files: Express.Multer.File[]) {
    const ticket = await this.resolve(token);
    if (ticket.status !== 'draft') throw new GoneException('This ticket has already been submitted');
    return this.attachments.uploadMany(ticket.issue_id, files, null);
  }

  async getTicketAttachment(token: string, attachmentId: number) {
    const ticket = await this.resolve(token);

    const { rows } = await this.db.query<{ stored_name: string; filename: string; mime_type: string }>(
      'SELECT stored_name, filename, mime_type FROM attachments WHERE id = $1 AND issue_id = $2',
      [attachmentId, ticket.issue_id],
    );
    const attachment = rows[0];
    if (!attachment) throw new NotFoundException('Attachment not found');

    const root = resolve(config.uploadDir);
    const path = resolve(root, attachment.stored_name);
    if (!path.startsWith(root + sep)) throw new NotFoundException('Attachment not found');
    return { path, filename: attachment.filename, mimeType: attachment.mime_type };
  }

  private async assertActiveEnvironment(environment: string, project: Project) {
    const { rows } = await this.db.query(
      'SELECT 1 FROM project_environments e JOIN projects p ON p.key = e.project WHERE e.key = $1 AND e.project = $2 AND e.is_active = true AND p.is_active = true',
      [environment, project],
    );
    if (!rows.length) throw new BadRequestException('Environment is invalid, inactive, or belongs to another project');
  }

  private async linkFor(issueId: number, actor: AuthUser, enableVendor: boolean, forceNew = false) {
    const { rows } = await this.db.query<{ id: number; status: Status }>(
      'SELECT id, status FROM issues WHERE id = $1',
      [issueId],
    );
    const issue = rows[0];
    if (!issue) throw new NotFoundException('Issue not found');
    if (issue.status === 'resolved' || issue.status === 'closed') {
      throw new GoneException('This ticket is resolved. Its shared links have expired');
    }
    if (enableVendor && issue.status === 'draft') {
      throw new BadRequestException('The requester must submit the ticket before vendor access can be enabled');
    }
    if (forceNew && issue.status !== 'draft' && issue.status !== 'submitted') {
      throw new BadRequestException('A new requester link is only available for draft or submitted tickets');
    }
    if (forceNew) {
      await this.revokeAll(issueId);
      return this.createLink(issueId, actor, issue.status, false, true);
    }

    const active = await this.db.query<LinkRow>(
      `SELECT id, expires_at, vendor_enabled, token_encrypted
       FROM share_links
       WHERE issue_id = $1 AND revoked_at IS NULL AND expires_at > now()
       ORDER BY id DESC LIMIT 1`,
      [issueId],
    );
    const existing = active.rows[0];

    if (existing?.token_encrypted) {
      let token: string;
      try {
        token = decryptShareToken(existing.token_encrypted);
      } catch {
        await this.revokeAll(issueId);
        return this.createLink(issueId, actor, issue.status, enableVendor);
      }
      if (enableVendor && !existing.vendor_enabled) {
        const updated = await this.db.query<{ expires_at: string }>(
          `UPDATE share_links
           SET vendor_enabled = true,
               expires_at = GREATEST(expires_at, now() + interval '30 days')
           WHERE id = $1 RETURNING expires_at`,
          [existing.id],
        );
        return {
          path: `/share/${token}`,
          expiresAt: updated.rows[0].expires_at,
          vendorEnabled: true,
        };
      }
      return {
        path: `/share/${token}`,
        expiresAt: existing.expires_at,
        vendorEnabled: existing.vendor_enabled,
      };
    }

    await this.revokeAll(issueId);
    return this.createLink(issueId, actor, issue.status, enableVendor);
  }

  private async createLink(
    issueId: number,
    actor: AuthUser,
    status: Status,
    enableVendor: boolean,
    requesterOnly = false,
  ) {
    const token = generateShareToken();
    const days = status === 'draft' || requesterOnly ? 7 : 30;
    const vendorEnabled = enableVendor || (status !== 'draft' && !requesterOnly);
    const { rows } = await this.db.query<{ expires_at: string }>(
      `INSERT INTO share_links
         (issue_id, kind, token_hash, token_encrypted, vendor_enabled, expires_at, created_by)
       VALUES ($1, 'ticket', $2, $3, $4, now() + ($5 || ' days')::interval, $6)
       RETURNING expires_at`,
      [issueId, hashShareToken(token), encryptShareToken(token), vendorEnabled, String(days), actor.id],
    );
    return {
      path: `/share/${token}`,
      expiresAt: rows[0].expires_at,
      vendorEnabled,
    };
  }

  private async revokeAll(issueId: number) {
    await this.db.query(
      `UPDATE share_links SET revoked_at = now()
       WHERE issue_id = $1 AND revoked_at IS NULL AND used_at IS NULL`,
      [issueId],
    );
  }

  private assertVendorAccess(ticket: ResolvedTicket) {
    if (ticket.status === 'draft' || !ticket.vendor_enabled) {
      throw new ForbiddenException('Vendor access is not enabled for this ticket');
    }
  }

  private allowedVendorStatuses(status: Status): Status[] {
    if (status === 'resolved' || status === 'closed' || status === 'cancelled') return [];
    const targets: Status[] = ['in_review', 'in_progress', 'resolved'];
    return targets.filter((target) => target !== status && canTransition(status, target));
  }

  private async resolve(token: string): Promise<ResolvedTicket> {
    const { rows } = await this.db.query<ResolvedTicket>(RESOLVE_SQL, [hashShareToken(token)]);
    if (!rows[0]) throw new GoneException('This link is invalid, expired or no longer active');
    if (rows[0].status === 'resolved' || rows[0].status === 'closed') {
      throw new GoneException('This ticket is resolved. Its shared links have expired');
    }
    return rows[0];
  }
}
