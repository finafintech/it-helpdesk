import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { config } from '../config';
import { parse } from '../common/validate';
import { DatabaseService } from '../database/database.module';
import { decryptSettingValue, encryptSettingValue } from '../jira/jira-crypto';

interface TicketMail {
  id: number;
  reference: string;
  subject: string;
  status: string;
  priority: string;
  project_name: string;
  requester_name: string;
  requester_email: string;
}

interface IncidentMail {
  reference: string;
  title: string;
  project_name: string;
  impact_level: string;
  started_at: string;
}

interface StoredMailSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  passwordEncrypted: string | null;
  mailFrom: string;
  appUrl: string;
}

interface MailConnection extends StoredMailSettings {
  password: string;
}

const mailSettingsSchema = z.object({
  host: z.string().trim().min(1, 'SMTP host is required').max(255),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean().default(false),
  user: z.string().trim().max(254).default(''),
  password: z.string().max(1000).optional(),
  mailFrom: z.string().trim().min(3, 'Sender address is required').max(254),
  appUrl: z.string().trim().url('Enter a full URL, including https://').max(500),
});

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly db: DatabaseService) {}

  async getSettings() {
    const stored = await this.readStoredSettings();
    if (stored) {
      return {
        configured: true,
        source: 'settings' as const,
        host: stored.host,
        port: stored.port,
        secure: stored.secure,
        user: stored.user,
        mailFrom: stored.mailFrom,
        appUrl: stored.appUrl,
        hasPassword: Boolean(stored.passwordEncrypted),
        updatedAt: (await this.readUpdatedAt()) ?? null,
      };
    }

    return {
      configured: Boolean(config.smtpHost),
      source: (config.smtpHost ? 'environment' : null) as 'environment' | null,
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      user: config.smtpUser,
      mailFrom: config.mailFrom,
      appUrl: config.appUrl,
      hasPassword: Boolean(config.smtpPass),
      updatedAt: null,
    };
  }

  async saveSettings(body: unknown) {
    const input = parse(mailSettingsSchema, body);
    const existing = await this.readStoredSettings();

    const value: StoredMailSettings = {
      host: input.host,
      port: input.port,
      secure: input.secure,
      user: input.user,
      passwordEncrypted: input.password
        ? encryptSettingValue(input.password)
        : (existing?.passwordEncrypted ?? null),
      mailFrom: input.mailFrom,
      appUrl: input.appUrl.replace(/\/+$/, ''),
    };

    try {
      await this.db.query(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES ('mail_settings', $1, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [JSON.stringify(value)],
      );
    } catch {
      throw new BadRequestException('Mail settings could not be saved');
    }

    return this.getSettings();
  }

  ticketCreated(issueId: number) {
    return this.ticket(issueId, 'created');
  }

  // Sent when a ticket moves to resolved or closed.
  ticketStatus(issueId: number) {
    return this.ticket(issueId, 'status');
  }

  async incidentCreated(incidentId: number) {
    try {
      const connection = await this.connection();
      if (!connection) return;

      const { rows } = await this.db.query<IncidentMail>(
        `SELECT i.reference, i.title, p.name AS project_name, i.impact_level, i.started_at
         FROM incidents i JOIN projects p ON p.key = i.project
         WHERE i.id = $1`,
        [incidentId],
      );
      const incident = rows[0];
      if (!incident) return;

      const recipients = await this.db.query<{ email: string }>(
        "SELECT email FROM users WHERE role IN ('admin', 'pjowner') AND is_active = true",
      );
      await this.deliver(
        connection,
        recipients.rows.map((row) => row.email),
        `[${incident.reference}] New incident: ${incident.title}`,
        [
          'A new incident has been reported.',
          '',
          `Reference: ${incident.reference}`,
          `Title: ${incident.title}`,
          `Project: ${incident.project_name}`,
          `Impact level: ${incident.impact_level}`,
          `Started at: ${new Date(incident.started_at).toLocaleString('en-GB')}`,
          '',
          `View incidents: ${connection.appUrl}/incidents`,
        ].join('\n'),
      );
    } catch (error) {
      this.logFailure('incident created', error);
    }
  }

  private async ticket(issueId: number, kind: 'created' | 'status') {
    try {
      const connection = await this.connection();
      if (!connection) return;

      const { rows } = await this.db.query<TicketMail>(
        `SELECT i.id,
                'ISS-' || lpad(i.id::text, 6, '0') AS reference,
                i.subject, i.status, i.priority,
                p.name AS project_name,
                r.name AS requester_name, r.email AS requester_email
         FROM issues i
         JOIN projects p ON p.key = i.project
         JOIN users r ON r.id = i.requester_id
         WHERE i.id = $1`,
        [issueId],
      );
      const ticket = rows[0];
      if (!ticket || ticket.status === 'draft') return;

      const [title, statusLine] =
        kind === 'created'
          ? ['Ticket created', 'Your support ticket has been created.']
          : ticket.status === 'resolved'
            ? ['Ticket resolved', 'Your support ticket has been resolved.']
            : ['Ticket closed', 'Your support ticket has been closed.'];

      await this.deliver(
        connection,
        [ticket.requester_email],
        `[${ticket.reference}] ${title}: ${ticket.subject}`,
        [
          `Hello ${ticket.requester_name},`,
          '',
          statusLine,
          '',
          `Reference: ${ticket.reference}`,
          `Subject: ${ticket.subject}`,
          `Project: ${ticket.project_name}`,
          `Priority: ${ticket.priority}`,
          `Status: ${ticket.status}`,
          '',
          `View your ticket: ${connection.appUrl}/issues/${ticket.id}`,
        ].join('\n'),
      );
    } catch (error) {
      this.logFailure(kind.toLowerCase(), error);
    }
  }

  private async deliver(connection: MailConnection, to: string[], subject: string, text: string) {
    if (!to.length) return;
    try {
      const transporter = nodemailer.createTransport({
        host: connection.host,
        port: connection.port,
        secure: connection.secure,
        auth: connection.user ? { user: connection.user, pass: connection.password } : undefined,
      });
      await transporter.sendMail({ from: connection.mailFrom, to: to.join(', '), subject, text });
    } catch (error) {
      this.logFailure(subject, error);
    }
  }

  // Settings saved in the admin UI win; otherwise fall back to SMTP_* environment variables.
  private async connection(): Promise<MailConnection | null> {
    const stored = await this.readStoredSettings();
    if (stored) return { ...stored, password: this.decryptPassword(stored) };
    if (!config.smtpHost) return null;
    return {
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      user: config.smtpUser,
      password: config.smtpPass,
      passwordEncrypted: null,
      mailFrom: config.mailFrom,
      appUrl: config.appUrl,
    };
  }

  private async readStoredSettings(): Promise<StoredMailSettings | null> {
    const { rows } = await this.db.query<{ value: string }>(
      "SELECT value FROM app_settings WHERE key = 'mail_settings'",
    );
    if (!rows[0]) return null;
    try {
      return JSON.parse(rows[0].value) as StoredMailSettings;
    } catch {
      this.logger.error('Stored mail settings are not valid JSON');
      return null;
    }
  }

  private async readUpdatedAt(): Promise<string | null> {
    const { rows } = await this.db.query<{ updated_at: string }>(
      "SELECT updated_at FROM app_settings WHERE key = 'mail_settings'",
    );
    return rows[0]?.updated_at ?? null;
  }

  private decryptPassword(stored: StoredMailSettings): string {
    if (!stored.passwordEncrypted) return '';
    try {
      return decryptSettingValue(stored.passwordEncrypted);
    } catch {
      this.logger.error('Stored SMTP password cannot be decrypted; re-save it in Settings → Mail');
      return '';
    }
  }

  private logFailure(label: string, error: unknown) {
    this.logger.error(`Mail failed (${label}): ${error instanceof Error ? error.message : String(error)}`);
  }
}
