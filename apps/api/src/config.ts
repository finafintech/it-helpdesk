import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Local development only: load the repo .env if present. Docker/production use real env vars.
for (const candidate of ['.env', '../../.env']) {
  const path = resolve(process.cwd(), candidate);
  if (existsSync(path)) {
    process.loadEnvFile(path);
    break;
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  apiHeaderKey: process.env.API_HEADER_KEY ?? '',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  maxUploadBytes: 10 * 1024 * 1024,
  // 32-byte key (64 hex chars or base64). Optional: Jira stays disabled until configured.
  jiraEncryptionKey: process.env.JIRA_ENCRYPTION_KEY ?? '',
  // Optional: mail is skipped until SMTP_HOST is set.
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  mailFrom: process.env.MAIL_FROM || process.env.SMTP_USER || 'helpdesk@localhost',
  // Base URL for ticket links in emails.
  appUrl: (process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')[0]
    .replace(/\/+$/, ''),
};
