import { BadRequestException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { parse } from '../common/validate';
import { MailService } from '../mail/mail.service';
import type { AuthUser } from '../users/user.types';
import { generateShareToken, hashShareToken } from '../share/share.tokens';
import { decryptShareToken, encryptShareToken } from '../share/share.crypto';
import {
  CUSTOMER_EFFECTS,
  IMPACT_LEVELS,
  INCIDENT_TYPES,
  RELATED_TEAMS,
  REPUTATION_IMPACTS,
  REPORT_STATUSES,
  SYSTEM_EFFECTS,
  type CustomerEffect,
  type ImpactLevel,
  type IncidentType,
  type RelatedTeam,
  type ReportStatus,
  type ReputationImpact,
  type SystemEffect,
} from './incident.types';
import { buildIncidentDocx } from './incident-docx';

const dateString = z.string().trim().min(1).refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'Enter a valid date and time',
});

const impactEntrySchema = z.object({
  impact: z.string().trim().max(2000).default(''),
  scope: z.string().trim().max(500).default(''),
});
const impactAssessmentSchema = z
  .object({
    customer: impactEntrySchema.optional(),
    operations: impactEntrySchema.optional(),
    finance: impactEntrySchema.optional(),
    system: impactEntrySchema.optional(),
    network: impactEntrySchema.optional(),
    compliance: impactEntrySchema.optional(),
  })
  .default({});

const incidentInputSchema = z
  .object({
    project: z.string().trim().min(1).max(80),
    title: z.string().trim().min(3).max(200),
    startedAt: dateString,
    endedAt: dateString.nullable().optional(),
    systemEffect: z.enum(SYSTEM_EFFECTS),
    customerEffect: z.enum(CUSTOMER_EFFECTS),
    reportStatus: z.enum(REPORT_STATUSES),
    incidentTypes: z.array(z.enum(INCIDENT_TYPES)).max(INCIDENT_TYPES.length).default([]),
    impactLevel: z.enum(IMPACT_LEVELS),
    reputationImpacts: z.array(z.enum(REPUTATION_IMPACTS)).max(REPUTATION_IMPACTS.length).default([]),
    hasCost: z.boolean(),
    costAmount: z.number().finite().nonnegative().nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    preventionNotes: z.string().trim().max(2000).nullable().optional(),
    relatedTeams: z.array(z.enum(RELATED_TEAMS)).max(RELATED_TEAMS.length).default([]),
    impactAssessment: impactAssessmentSchema,
    acknowledgements: z.array(z.string().trim().max(200)).max(4).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.endedAt && Date.parse(value.endedAt) < Date.parse(value.startedAt)) {
      ctx.addIssue({ code: 'custom', path: ['endedAt'], message: 'End time must be after start time' });
    }
    if (value.hasCost && (value.costAmount === null || value.costAmount === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['costAmount'], message: 'Enter the loss amount' });
    }
  });

const listQuerySchema = z.object({
  project: z.string().trim().min(1).max(80).optional(),
});

interface IncidentRow {
  id: number;
  reference: string;
  project: string;
  project_name: string;
  title: string;
  started_at: string;
  ended_at: string | null;
  system_effect: SystemEffect;
  customer_effect: CustomerEffect;
  report_status: ReportStatus;
  incident_types: IncidentType[];
  impact_level: ImpactLevel;
  reputation_impacts: ReputationImpact[];
  has_cost: boolean;
  cost_amount: string | null;
  notes: string | null;
  prevention_notes: string | null;
  impact_assessment: Record<string, { impact?: string; scope?: string }>;
  related_teams: RelatedTeam[];
  acknowledgements: string[];
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
}

const SELECT_INCIDENT = `
  SELECT i.id,
         i.reference,
         i.project, p.name AS project_name, i.title,
         i.started_at, i.ended_at,
         i.system_effect, i.customer_effect,
         i.report_status, i.incident_types, i.impact_level, i.reputation_impacts,
         i.has_cost, i.cost_amount, i.notes, i.prevention_notes, i.impact_assessment, i.related_teams,
         i.acknowledgements,
         u.name AS created_by_name,
         i.created_at, i.updated_at
  FROM incidents i
  JOIN projects p ON p.key = i.project
  LEFT JOIN users u ON u.id = i.created_by`;

function mapIncident(row: IncidentRow) {
  return {
    id: row.id,
    reference: row.reference,
    project: row.project,
    projectName: row.project_name,
    title: row.title,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    systemEffect: row.system_effect,
    customerEffect: row.customer_effect,
    reportStatus: row.report_status,
    incidentTypes: row.incident_types,
    impactLevel: row.impact_level,
    reputationImpacts: row.reputation_impacts,
    hasCost: row.has_cost,
    costAmount: row.cost_amount === null ? null : Number(row.cost_amount),
    notes: row.notes,
    preventionNotes: row.prevention_notes,
    impactAssessment: row.impact_assessment ?? {},
    relatedTeams: row.related_teams,
    acknowledgements: row.acknowledgements ?? [],
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class IncidentsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
  ) {}

  async list(query: Record<string, string>) {
    const input = parse(listQuerySchema, query);
    const params: unknown[] = [];
    const where = input.project ? 'WHERE i.project = $1' : '';
    if (input.project) params.push(input.project);

    const { rows } = await this.db.query<IncidentRow>(
      // shortcut: all incidents fit in one response; paginate when the log grows.
      `${SELECT_INCIDENT} ${where} ORDER BY i.started_at DESC`,
      params,
    );
    return rows.map(mapIncident);
  }

  async create(user: AuthUser, body: unknown) {
    const input = parse(incidentInputSchema, body);
    await this.assertActiveProject(input.project);

    const { rows } = await this.db.query<{ id: number }>(
      `INSERT INTO incidents
         (project, title, started_at, ended_at, system_effect, customer_effect,
          has_cost, cost_amount, notes, related_teams, prevention_notes, impact_assessment,
          report_status, incident_types, impact_level, reputation_impacts, created_by, acknowledgements)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb,
               $13, $14, $15, $16, $17, $18)
       RETURNING id`,
      [
        input.project,
        input.title,
        new Date(input.startedAt),
        input.endedAt ? new Date(input.endedAt) : null,
        input.systemEffect,
        input.customerEffect,
        input.hasCost,
        input.hasCost ? input.costAmount : null,
        input.notes || null,
        input.relatedTeams,
        input.preventionNotes || null,
        JSON.stringify(input.impactAssessment),
        input.reportStatus,
        input.incidentTypes,
        input.impactLevel,
        input.reputationImpacts,
        user.id,
        input.acknowledgements,
      ],
    );
    void this.mail.incidentCreated(rows[0].id);
    return this.find(rows[0].id);
  }

  async update(id: number, body: unknown) {
    const input = parse(incidentInputSchema, body);
    await this.assertActiveProject(input.project);

    const { rows } = await this.db.query<{ id: number }>(
      `UPDATE incidents
       SET project = $1, title = $2, started_at = $3, ended_at = $4,
           system_effect = $5, customer_effect = $6,
           has_cost = $7, cost_amount = $8, notes = $9,
           related_teams = $10, prevention_notes = $11,
           impact_assessment = $12::jsonb,
           report_status = $13, incident_types = $14, impact_level = $15, reputation_impacts = $16,
           acknowledgements = $17, updated_at = now()
       WHERE id = $18
       RETURNING id`,
      [
        input.project,
        input.title,
        new Date(input.startedAt),
        input.endedAt ? new Date(input.endedAt) : null,
        input.systemEffect,
        input.customerEffect,
        input.hasCost,
        input.hasCost ? input.costAmount : null,
        input.notes || null,
        input.relatedTeams,
        input.preventionNotes || null,
        JSON.stringify(input.impactAssessment),
        input.reportStatus,
        input.incidentTypes,
        input.impactLevel,
        input.reputationImpacts,
        input.acknowledgements,
        id,
      ],
    );
    if (!rows[0]) throw new NotFoundException('Incident not found');
    return this.find(id);
  }

  async document(id: number) {
    const incident = await this.find(id);
    return {
      buffer: buildIncidentDocx(incident),
      filename: `${incident.reference} Incident Report.docx`,
    };
  }

  async createShareLink(id: number, actor: AuthUser) {
    await this.find(id);

    const { rows } = await this.db.query<{ token_encrypted: string | null; expires_at: string }>(
      `SELECT token_encrypted, expires_at
       FROM incident_share_links
       WHERE incident_id = $1 AND revoked_at IS NULL AND expires_at > now()
       ORDER BY id DESC LIMIT 1`,
      [id],
    );
    const active = rows[0];
    if (active?.token_encrypted) {
      try {
        return { path: `/share/incident/${decryptShareToken(active.token_encrypted)}`, expiresAt: active.expires_at };
      } catch {
        // Fall through and replace an unreadable token.
      }
    }

    const token = generateShareToken();
    await this.db.query(
      'UPDATE incident_share_links SET revoked_at = now() WHERE incident_id = $1 AND revoked_at IS NULL',
      [id],
    );
    const created = await this.db.query<{ expires_at: string }>(
      `INSERT INTO incident_share_links (incident_id, token_hash, token_encrypted, expires_at, created_by)
       VALUES ($1, $2, $3, now() + interval '30 days', $4)
       RETURNING expires_at`,
      [id, hashShareToken(token), encryptShareToken(token), actor.id],
    );
    return { path: `/share/incident/${token}`, expiresAt: created.rows[0].expires_at };
  }

  async getSharedIncident(token: string) {
    const { rows } = await this.db.query<{ incident_id: number }>(
      `SELECT incident_id FROM incident_share_links
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
       LIMIT 1`,
      [hashShareToken(token)],
    );
    if (!rows[0]) throw new GoneException('This link is invalid, expired or no longer active');
    return this.find(rows[0].incident_id);
  }

  private async find(id: number) {
    const { rows } = await this.db.query<IncidentRow>(`${SELECT_INCIDENT} WHERE i.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Incident not found');
    return mapIncident(rows[0]);
  }

  private async assertActiveProject(key: string) {
    const { rows } = await this.db.query('SELECT 1 FROM projects WHERE key = $1 AND is_active = true', [key]);
    if (!rows.length) throw new BadRequestException('Project is invalid or inactive');
  }
}
