import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { parse } from '../common/validate';
import { type Project } from '../issues/issue.types';
import { decryptSettingValue, decryptTokenWithKey, encryptSettingValue, encryptTokenWithKey, parseJiraKey } from './jira-crypto';
import { config } from '../config';

const projectSchema = z.string().trim().min(1).max(80);
const encryptionKeySchema = z.object({ key: z.string().trim().min(1).max(200) });

const settingsSchema = z
  .object({
    baseUrl: z
      .string()
      .trim()
      .url()
      .max(500)
      .refine((value) => /^https?:\/\//i.test(value), 'Base URL must start with http:// or https://'),
    projectKey: z
      .string()
      .trim()
      .min(1)
      .max(30)
      .regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'Use letters, numbers and underscores'),
    issueType: z.string().trim().min(1).max(50).default('Task'),
    authType: z.enum(['basic', 'bearer']).default('basic'),
    email: z.string().trim().email().max(254).nullable().optional(),
    apiToken: z.string().min(1).max(4000).optional(),
    isEnabled: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    if (value.authType === 'basic' && !value.email) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Email is required for basic authentication' });
    }
  });

interface SettingsRow {
  project: Project;
  base_url: string;
  project_key: string;
  issue_type: string;
  auth_type: 'basic' | 'bearer';
  auth_email: string | null;
  api_token_encrypted: string;
  is_enabled: boolean;
  updated_at: string;
}

export interface JiraConnection {
  baseUrl: string;
  projectKey: string;
  issueType: string;
  authType: 'basic' | 'bearer';
  email: string | null;
  token: string;
}

export interface JiraIssueInput {
  subject: string;
  description: string;
  reference: string;
  environment: string;
  project: string;
  priority: string;
  requesterName: string;
}

function publicSettings(row: SettingsRow) {
  return {
    project: row.project,
    baseUrl: row.base_url,
    projectKey: row.project_key,
    issueType: row.issue_type,
    authType: row.auth_type,
    authEmail: row.auth_email,
    isEnabled: row.is_enabled,
    configured: true,
    updatedAt: row.updated_at,
  };
}

@Injectable()
export class JiraService {
  constructor(private readonly db: DatabaseService) {}

  async availability() {
    const { rows } = await this.db.query<SettingsRow>('SELECT * FROM project_jira_settings');
    const projects = await this.db.query<{ key: string }>('SELECT key FROM projects WHERE is_active = true ORDER BY name');
    return projects.rows.map(({ key: project }) => {
      const row = rows.find((candidate) => candidate.project === project);
      return {
        project,
        available: Boolean(row?.is_enabled),
        projectKey: row?.project_key ?? null,
      };
    });
  }

  async list() {
    const { rows } = await this.db.query<SettingsRow>('SELECT * FROM project_jira_settings');
    const projects = await this.db.query<{ key: string }>('SELECT key FROM projects WHERE is_active = true ORDER BY name');
    return projects.rows.map(({ key: project }) => {
      const row = rows.find((candidate) => candidate.project === project);
      return row
        ? publicSettings(row)
        : {
            project,
            baseUrl: null,
            projectKey: null,
            issueType: null,
            authType: null,
            authEmail: null,
            isEnabled: false,
            configured: false,
            updatedAt: null,
          };
    });
  }

  async upsert(projectParam: string, body: unknown) {
    const project = parse(projectSchema, projectParam);
    const input = parse(settingsSchema, body);
    const activeProject = await this.db.query('SELECT 1 FROM projects WHERE key = $1 AND is_active = true', [project]);
    if (!activeProject.rows.length) throw new BadRequestException('Project is invalid or inactive');

    const { rows: existingRows } = await this.db.query<SettingsRow>(
      'SELECT * FROM project_jira_settings WHERE project = $1',
      [project],
    );
    const existing = existingRows[0];
    if (!input.apiToken && !existing) throw new BadRequestException('API token is required');

    const encrypted = input.apiToken
      ? encryptTokenWithKey(input.apiToken, await this.getEncryptionKey())
      : existing.api_token_encrypted;
    const baseUrl = input.baseUrl.replace(/\/+$/, '');
    const email = input.authType === 'basic' ? (input.email ?? null) : null;

    const { rows } = await this.db.query<SettingsRow>(
      `INSERT INTO project_jira_settings
         (project, base_url, project_key, issue_type, auth_type, auth_email, api_token_encrypted, is_enabled, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
       ON CONFLICT (project) DO UPDATE SET
         base_url = EXCLUDED.base_url,
         project_key = EXCLUDED.project_key,
         issue_type = EXCLUDED.issue_type,
         auth_type = EXCLUDED.auth_type,
         auth_email = EXCLUDED.auth_email,
         api_token_encrypted = EXCLUDED.api_token_encrypted,
         is_enabled = EXCLUDED.is_enabled,
         updated_at = now()
       RETURNING *`,
      [project, baseUrl, input.projectKey, input.issueType, input.authType, email, encrypted, input.isEnabled],
    );
    return publicSettings(rows[0]);
  }

  async encryptionKeyStatus() {
    const { rows } = await this.db.query<{ updated_at: string }>(
      "SELECT updated_at FROM app_settings WHERE key = 'jira_encryption_key'",
    );
    const row = rows[0];
    return {
      configured: Boolean(row || config.jiraEncryptionKey),
      source: row ? 'settings' : config.jiraEncryptionKey ? 'environment' : null,
      updatedAt: row?.updated_at ?? null,
    };
  }

  async saveEncryptionKey(body: unknown) {
    const input = parse(encryptionKeySchema, body);
    try {
      parseJiraKey(input.key);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid Jira encryption key');
    }
    await this.db.query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('jira_encryption_key', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [encryptSettingValue(input.key)],
    );
    return this.encryptionKeyStatus();
  }

  private async getEncryptionKey(): Promise<Buffer> {
    const { rows } = await this.db.query<{ value: string }>(
      "SELECT value FROM app_settings WHERE key = 'jira_encryption_key'",
    );
    if (rows[0]) {
      try {
        return parseJiraKey(decryptSettingValue(rows[0].value));
      } catch {
        throw new ServiceUnavailableException(
          'The stored Jira encryption key cannot be decrypted. Re-save it in Settings → Jira projects.',
        );
      }
    }

    if (config.jiraEncryptionKey) {
      try {
        return parseJiraKey(config.jiraEncryptionKey);
      } catch {
        // Fall through to the configuration error below.
      }
    }

    throw new ServiceUnavailableException(
      'Jira encryption key is not configured. Set it in Settings → Jira projects.',
    );
  }

  async getConnection(project: Project): Promise<JiraConnection | null> {
    const { rows } = await this.db.query<SettingsRow>(
      'SELECT * FROM project_jira_settings WHERE project = $1 AND is_enabled = true',
      [project],
    );
    const row = rows[0];
    if (!row) return null;
    if (row.auth_type === 'basic' && !row.auth_email) {
      throw new BadRequestException('Jira basic authentication is missing an email address');
    }
    let token: string;
    try {
      token = decryptTokenWithKey(row.api_token_encrypted, await this.getEncryptionKey());
    } catch {
      throw new BadRequestException('The stored Jira token cannot be decrypted. Ask an administrator to re-save it.');
    }
    return {
      baseUrl: row.base_url.replace(/\/+$/, ''),
      projectKey: row.project_key,
      issueType: row.issue_type,
      authType: row.auth_type,
      email: row.auth_email,
      token,
    };
  }

  async createIssue(input: JiraIssueInput, connection: JiraConnection) {
    const authorization =
      connection.authType === 'basic'
        ? `Basic ${Buffer.from(`${connection.email}:${connection.token}`).toString('base64')}`
        : `Bearer ${connection.token}`;

    const description = [
      input.description,
      '',
      '---',
      `Helpdesk reference: ${input.reference}`,
      `Project: ${input.project}`,
      `Environment: ${input.environment}`,
      `Priority: ${input.priority}`,
      `Requester: ${input.requesterName}`,
    ].join('\n');

    let response: Response;
    try {
      response = await fetch(`${connection.baseUrl}/rest/api/2/issue`, {
        method: 'POST',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          fields: {
            project: { key: connection.projectKey },
            summary: `${input.reference}: ${input.subject}`,
            description,
            issuetype: { name: connection.issueType },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown network error';
      throw new Error(`Could not reach Jira: ${message}`);
    }

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Jira returned ${response.status}: ${text.slice(0, 300)}`);
    }

    let data: { key?: string };
    try {
      data = JSON.parse(text) as { key?: string };
    } catch {
      throw new Error('Jira returned an invalid response');
    }
    if (!data.key) throw new Error('Jira did not return an issue key');

    return { key: data.key, url: `${connection.baseUrl}/browse/${data.key}` };
  }
}
