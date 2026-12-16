import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { parse } from '../common/validate';
import type { AuthUser } from '../users/user.types';
import { assertCanView, canEditIssue } from './issue-access';
import { JiraService } from '../jira/jira.service';
import { MailService } from '../mail/mail.service';
import {
  canTransition,
  PRIORITIES,
  STATUSES,
  type Environment,
  type Priority,
  type Project,
  type RawIssue,
  type Status,
} from './issue.types';

const listQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  environment: z.string().trim().min(1).max(80).optional(),
  project: z.string().trim().min(1).max(80).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const summaryQuerySchema = listQuerySchema.omit({ page: true, pageSize: true });
type IssueFilters = z.infer<typeof summaryQuerySchema>;

const createIssueSchema = z.object({
  subject: z.string().trim().min(5).max(200),
  description: z.string().trim().min(10).max(10000),
  categoryId: z.coerce.number().int().positive(),
  priority: z.enum(PRIORITIES).default('medium'),
  environment: z.string().trim().min(1).max(80),
  project: z.string().trim().min(1).max(80),
  createInJira: z.boolean().default(false),
});

const updateIssueSchema = z
  .object({
    subject: z.string().trim().min(5).max(200),
    description: z.string().trim().min(10).max(10000),
    categoryId: z.coerce.number().int().positive(),
    priority: z.enum(PRIORITIES),
    environment: z.string().trim().min(1).max(80),
    project: z.string().trim().min(1).max(80),
    status: z.enum(STATUSES),
    assigneeId: z.number().int().positive().nullable(),
    cancelReason: z.string().trim().min(5).max(1000),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'No fields to update' });

type UpdateIssue = z.infer<typeof updateIssueSchema>;

const commentSchema = z.object({
  body: z.string().trim().min(2, 'Enter at least 2 characters').max(2000, 'Keep the note under 2,000 characters'),
});

interface IssueRow {
  id: number;
  reference: string;
  subject: string;
  description: string;
  category_id: number;
  category_name: string;
  priority: Priority;
  environment: Environment;
  environment_name: string;
  project_name: string;
  project: Project;
  status: Status;
  requester_id: number;
  requester_name: string;
  requester_email: string;
  assignee_id: number | null;
  assignee_name: string | null;
  assignee_email: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
  jira_issue_key: string | null;
  jira_issue_url: string | null;
  jira_sync_status: 'not_requested' | 'pending' | 'synced' | 'failed';
  jira_sync_error: string | null;
  jira_synced_at: string | null;
}

interface IssueDbRow extends RawIssue {
  subject: string;
  description: string;
  category_id: number;
  priority: Priority;
  environment: Environment;
  project: Project;
  assignee_id: number | null;
}

const SELECT_ISSUE = `
  SELECT i.id,
         'ISS-' || lpad(i.id::text, 6, '0') AS reference,
         i.subject, i.description,
         i.category_id, c.name AS category_name,
         i.priority, i.environment, COALESCE(e.name, i.environment) AS environment_name, i.project, p.name AS project_name, i.status,
         i.requester_id, r.name AS requester_name, r.email AS requester_email,
         i.assignee_id, a.name AS assignee_name, a.email AS assignee_email,
         i.created_at, i.updated_at, i.resolved_at, i.closed_at,
         i.jira_issue_key, i.jira_issue_url, i.jira_sync_status, i.jira_sync_error, i.jira_synced_at
  FROM issues i
  JOIN projects p ON p.key = i.project
  JOIN categories c ON c.id = i.category_id
  LEFT JOIN project_environments e ON e.project = i.project AND e.key = i.environment
  JOIN users r ON r.id = i.requester_id
  LEFT JOIN users a ON a.id = i.assignee_id`;

function mapIssue(row: IssueRow) {
  return {
    id: row.id,
    reference: row.reference,
    subject: row.subject,
    description: row.description,
    categoryId: row.category_id,
    categoryName: row.category_name,
    priority: row.priority,
    environment: row.environment,
    environmentName: row.environment_name,
    project: row.project,
    projectName: row.project_name,
    status: row.status,
    requesterId: row.requester_id,
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name,
    assigneeEmail: row.assignee_email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
    closedAt: row.closed_at,
    jiraIssueKey: row.jira_issue_key,
    jiraIssueUrl: row.jira_issue_url,
    jiraSyncStatus: row.jira_sync_status,
    jiraSyncError: row.jira_sync_error,
    jiraSyncedAt: row.jira_synced_at,
  };
}


@Injectable()
export class IssuesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jira: JiraService,
    private readonly mail: MailService,
  ) {}

  async list(user: AuthUser, rawQuery: unknown) {
    const query = parse(listQuerySchema, rawQuery);
    const { whereSql, params } = this.buildWhere(user, query);

    const count = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM issues i ${whereSql}`,
      params,
    );

    const offset = (query.page - 1) * query.pageSize;
    const pageParams = [...params, query.pageSize, offset];
    const { rows } = await this.db.query<IssueRow>(
      `${SELECT_ISSUE} ${whereSql}
       ORDER BY i.created_at DESC, i.id DESC
       LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );

    return {
      data: rows.map(mapIssue),
      page: query.page,
      pageSize: query.pageSize,
      total: count.rows[0].total,
    };
  }

  async summary(user: AuthUser, rawQuery: unknown) {
    const query = parse(summaryQuerySchema, rawQuery);
    const { whereSql, params } = this.buildWhere(user, query);
    const bucket = (select: string, from: string, groupBy: string) =>
      this.db.query<{ key: string; label: string; count: number }>(
        `SELECT ${select}, count(*)::int AS count ${from} ${whereSql} GROUP BY ${groupBy} ORDER BY count DESC`,
        params,
      );

    const [total, byStatus, byPriority, byProject, byCategory] = await Promise.all([
      this.db.query<{ total: number }>(`SELECT count(*)::int AS total FROM issues i ${whereSql}`, params),
      bucket('i.status AS key, i.status AS label', 'FROM issues i', 'i.status'),
      bucket('i.priority AS key, i.priority AS label', 'FROM issues i', 'i.priority'),
      bucket(
        'i.project AS key, p.name AS label',
        'FROM issues i JOIN projects p ON p.key = i.project',
        'i.project, p.name',
      ),
      bucket(
        'c.id::text AS key, c.name AS label',
        'FROM issues i JOIN categories c ON c.id = i.category_id',
        'c.id, c.name',
      ),
    ]);

    return {
      total: total.rows[0].total,
      byStatus: byStatus.rows,
      byPriority: byPriority.rows,
      byProject: byProject.rows,
      byCategory: byCategory.rows,
    };
  }

  private buildWhere(user: AuthUser, query: IssueFilters) {
    const where: string[] = [];
    const params: unknown[] = [];

    if (user.role === 'requester') {
      params.push(user.id);
      where.push(`i.requester_id = $${params.length}`);
      where.push(`i.status <> 'draft'`);
    }
    if (query.status) {
      params.push(query.status);
      where.push(`i.status = $${params.length}`);
    }
    if (query.priority) {
      params.push(query.priority);
      where.push(`i.priority = $${params.length}`);
    }
    if (query.environment) {
      params.push(query.environment);
      where.push(`i.environment = $${params.length}`);
    }
    if (query.project) {
      params.push(query.project);
      where.push(`i.project = $${params.length}`);
    }
    if (query.categoryId) {
      params.push(query.categoryId);
      where.push(`i.category_id = $${params.length}`);
    }
    if (query.search) {
      params.push(`%${query.search}%`);
      where.push(`(i.subject ILIKE $${params.length} OR i.description ILIKE $${params.length}
                   OR ('ISS-' || lpad(i.id::text, 6, '0')) ILIKE $${params.length})`);
    }

    return { whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
  }

  async get(id: number, user: AuthUser) {
    const raw = await this.findRaw(id);
    assertCanView(raw, user);

    const [issue, attachments, history, comments] = await Promise.all([
      this.db.query<IssueRow>(`${SELECT_ISSUE} WHERE i.id = $1`, [id]),
      this.db.query(
        `SELECT at.id, at.filename, at.mime_type AS "mimeType", at.size_bytes AS "sizeBytes",
                at.created_at AS "createdAt", u.name AS "uploadedByName"
         FROM attachments at LEFT JOIN users u ON u.id = at.uploaded_by
         WHERE at.issue_id = $1 ORDER BY at.created_at`,
        [id],
      ),
      this.db.query(
        `SELECT h.id, h.action, h.field, h.from_value AS "fromValue", h.to_value AS "toValue",
                h.reason, h.created_at AS "createdAt", u.name AS "actorName"
         FROM issue_history h LEFT JOIN users u ON u.id = h.actor_id
         WHERE h.issue_id = $1 ORDER BY h.created_at, h.id`,
        [id],
      ),
      this.db.query(
        `SELECT id, author_name AS "authorName", body, created_at AS "createdAt"
         FROM issue_comments WHERE issue_id = $1 ORDER BY created_at`,
        [id],
      ),
    ]);

    return {
      ...mapIssue(issue.rows[0]),
      attachments: attachments.rows,
      history: history.rows,
      comments: comments.rows,
    };
  }

  async create(user: AuthUser, body: unknown) {
    const input = parse(createIssueSchema, body);
    await this.assertActiveCategory(input.categoryId, input.project);
    await this.assertActiveEnvironment(input.environment, input.project);

    const jiraConnection = input.createInJira ? await this.jira.getConnection(input.project) : null;
    if (input.createInJira && !jiraConnection) {
      throw new BadRequestException(`Jira is not configured for project ${input.project}`);
    }

    const id = await this.db.transaction(async (client) => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO issues
           (subject, description, category_id, priority, environment, project, requester_id, jira_sync_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          input.subject,
          input.description,
          input.categoryId,
          input.priority,
          input.environment,
          input.project,
          user.id,
          input.createInJira ? 'pending' : 'not_requested',
        ],
      );
      await client.query(
        `INSERT INTO issue_history (issue_id, actor_id, action) VALUES ($1, $2, 'created')`,
        [rows[0].id, user.id],
      );
      return rows[0].id;
    });

    // Mail is fire-and-forget: a mail failure must not fail the ticket.
    void this.mail.ticketCreated(id);
    const created = await this.get(id, user);
    if (!jiraConnection) return created;
    try {
      const result = await this.jira.createIssue(
        {
          subject: created.subject,
          description: created.description,
          reference: created.reference,
          environment: created.environmentName,
          project: created.project,
          priority: created.priority,
          requesterName: created.requesterName,
        },
        jiraConnection,
      );
      await this.db.query(
        `UPDATE issues
         SET jira_issue_key = $2, jira_issue_url = $3, jira_sync_status = 'synced',
             jira_sync_error = NULL, jira_synced_at = now()
         WHERE id = $1`,
        [id, result.key, result.url],
      );
      await this.db.query(
        `INSERT INTO issue_history (issue_id, actor_id, action, field, to_value)
         VALUES ($1, $2, 'jira_linked', 'jira', $3)`,
        [id, user.id, result.key],
      );
    } catch (error) {
      // The local issue is already stored; record the failure instead of losing the request.
      const message = (error instanceof Error ? error.message : 'Unknown Jira error').slice(0, 500);
      await this.db.query(
        `UPDATE issues SET jira_sync_status = 'failed', jira_sync_error = $2 WHERE id = $1`,
        [id, message],
      );
      await this.db.query(
        `INSERT INTO issue_history (issue_id, actor_id, action, field)
         VALUES ($1, $2, 'jira_sync_failed', 'jira')`,
        [id, user.id],
      );
    }

    return this.get(id, user);
  }

  async update(id: number, user: AuthUser, body: unknown) {
    const input = parse(updateIssueSchema, body);
    const current = await this.findDbRow(id);
    assertCanView(current, user);

    if (!canEditIssue(current, user)) {
      throw new ForbiddenException('This issue can no longer be edited');
    }
    if (user.role === 'requester' && ('status' in input || 'assigneeId' in input)) {
      throw new ForbiddenException('Requesters cannot change status or assignee');
    }
    const categoryChanged = input.categoryId !== undefined && input.categoryId !== current.category_id;
    const projectChanged = input.project !== undefined && input.project !== current.project;
    const environmentChanged = input.environment !== undefined && input.environment !== current.environment;
    if (categoryChanged || projectChanged) {
      await this.assertActiveCategory(
        input.categoryId ?? current.category_id,
        input.project ?? current.project,
      );
    }
    if (environmentChanged || projectChanged) {
      await this.assertActiveEnvironment(
        input.environment ?? current.environment,
        input.project ?? current.project,
      );
    }
    if (input.assigneeId != null) await this.assertAssignable(input.assigneeId);
    if (input.status && input.status !== current.status && !canTransition(current.status, input.status)) {
      throw new BadRequestException(`Cannot move an issue from ${current.status} to ${input.status}`);
    }
    if (input.status === 'cancelled' && input.status !== current.status && !input.cancelReason) {
      throw new BadRequestException('A reason is required to cancel a ticket');
    }

    const { cancelReason, ...changes } = input;
    const columns: Record<string, keyof IssueDbRow> = {
      subject: 'subject',
      description: 'description',
      categoryId: 'category_id',
      priority: 'priority',
      environment: 'environment',
      project: 'project',
      status: 'status',
      assigneeId: 'assignee_id',
    };
    const sets: string[] = [];
    const params: unknown[] = [];
    const events: { field: string; from: string | null; to: string | null; reason: string | null }[] = [];

    for (const [field, value] of Object.entries(changes) as [keyof UpdateIssue, unknown][]) {
      const column = columns[field];
      const before = current[column];
      if (String(before ?? '') === String(value ?? '')) continue;

      params.push(value);
      sets.push(`${column} = $${params.length}`);
      events.push({
        field,
        from: before == null ? null : String(before),
        to: value == null ? null : String(value),
        reason: field === 'status' && value === 'cancelled' ? (cancelReason ?? null) : null,
      });

      if (field === 'status') {
        // Closing a resolved ticket keeps its resolution time.
        if (value === 'resolved') sets.push('resolved_at = now()');
        else if (value !== 'closed') sets.push('resolved_at = NULL');
        sets.push(value === 'closed' ? 'closed_at = now()' : 'closed_at = NULL');
      }
    }

    if (sets.length) {
      params.push(id);
      await this.db.transaction(async (client) => {
        await client.query(
          `UPDATE issues SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`,
          params,
        );
        for (const event of events) {
          await client.query(
            `INSERT INTO issue_history (issue_id, actor_id, action, field, from_value, to_value, reason)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              id,
              user.id,
              event.field === 'status' ? 'status_changed' : event.field === 'assigneeId' ? 'assigned' : 'updated',
              event.field,
              event.from,
              event.to,
              event.reason,
            ],
          );
        }
      });
    }

    const updated = await this.get(id, user);
    if (input.status && input.status !== current.status && (input.status === 'resolved' || input.status === 'closed')) {
      void this.mail.ticketStatus(id);
    }
    return updated;
  }

  async addComment(id: number, user: AuthUser, body: unknown) {
    const input = parse(commentSchema, body);
    const current = await this.findRaw(id);
    assertCanView(current, user);
    if (current.status === 'draft') {
      throw new BadRequestException('Wait for the requester to submit this ticket before adding notes');
    }

    const { rows } = await this.db.query(
      `INSERT INTO issue_comments (issue_id, author_name, body, source)
       VALUES ($1, $2, $3, 'agent')
       RETURNING id, author_name AS "authorName", body, created_at AS "createdAt"`,
      [id, user.name, input.body],
    );
    return rows[0];
  }

  private async findRaw(id: number): Promise<RawIssue> {
    const { rows } = await this.db.query<RawIssue>(
      'SELECT id, requester_id, status FROM issues WHERE id = $1',
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Issue not found');
    return rows[0];
  }

  private async findDbRow(id: number): Promise<IssueDbRow> {
    const { rows } = await this.db.query<IssueDbRow>(
      `SELECT id, subject, description, category_id, priority, environment, project, status, requester_id, assignee_id
       FROM issues WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Issue not found');
    return rows[0];
  }

  private async assertActiveCategory(categoryId: number, project: Project) {
    const { rows } = await this.db.query(
      'SELECT 1 FROM categories WHERE id = $1 AND project = $2 AND is_active = true',
      [categoryId, project],
    );
    if (!rows.length) throw new BadRequestException('Category is invalid, inactive, or belongs to another project');
  }

  private async assertActiveEnvironment(environment: string, project: Project) {
    const { rows } = await this.db.query(
      'SELECT 1 FROM project_environments e JOIN projects p ON p.key = e.project WHERE e.key = $1 AND e.project = $2 AND e.is_active = true AND p.is_active = true',
      [environment, project],
    );
    if (!rows.length) throw new BadRequestException('Environment is invalid, inactive, or belongs to another project');
  }

  private async assertAssignable(userId: number) {
    const { rows } = await this.db.query(
      "SELECT 1 FROM users WHERE id = $1 AND role IN ('pjowner', 'admin') AND is_active = true",
      [userId],
    );
    if (!rows.length) throw new BadRequestException('Assignee must be an active project owner or administrator');
  }
}
