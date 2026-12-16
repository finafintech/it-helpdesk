import { ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { config } from '../config';

function aesEncrypt(value: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join('.');
}

function aesDecrypt(payload: string, key: Buffer): string {
  const [ivPart, tagPart, dataPart] = payload.split('.');
  if (!ivPart || !tagPart || !dataPart) throw new Error('Stored encrypted value is malformed');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivPart, 'base64'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, 'base64')), decipher.final()]).toString('utf8');
}

export function parseJiraKey(raw: string): Buffer {
  const value = raw.trim();
  if (!value) throw new Error('Jira encryption key is required');
  const key = /^[0-9a-fA-F]{64}$/.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
  if (key.length !== 32) throw new Error('Jira encryption key must be 32 bytes (64 hex characters or base64)');
  return key;
}

function configKey(): Buffer {
  if (!config.jiraEncryptionKey) {
    throw new ServiceUnavailableException('JIRA_ENCRYPTION_KEY is not configured');
  }
  try {
    return parseJiraKey(config.jiraEncryptionKey);
  } catch (error) {
    throw new ServiceUnavailableException(error instanceof Error ? error.message : 'Invalid JIRA_ENCRYPTION_KEY');
  }
}

// AES-256-GCM: payload = base64(iv).base64(authTag).base64(ciphertext)
export function encryptTokenWithKey(token: string, key: Buffer): string {
  return aesEncrypt(token, key);
}

export function decryptTokenWithKey(payload: string, key: Buffer): string {
  return aesDecrypt(payload, key);
}

// Environment fallback kept for deployments that already set JIRA_ENCRYPTION_KEY.
export function encryptToken(token: string): string {
  return encryptTokenWithKey(token, configKey());
}

export function decryptToken(payload: string): string {
  return decryptTokenWithKey(payload, configKey());
}

// The admin-entered key is itself encrypted with a key derived from JWT_SECRET.
function settingsKey(): Buffer {
  return createHash('sha256').update(`helpdesk-settings:${config.jwtSecret}`).digest();
}

export function encryptSettingValue(value: string): string {
  return aesEncrypt(value, settingsKey());
}

export function decryptSettingValue(payload: string): string {
  return aesDecrypt(payload, settingsKey());
}
