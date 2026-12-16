import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve, sep } from 'node:path';
import { config } from '../config';
import { DatabaseService } from '../database/database.module';
import { assertCanView } from '../issues/issue-access';
import { canEditIssue } from '../issues/issue-access';
import type { RawIssue } from '../issues/issue.types';
import type { AuthUser } from '../users/user.types';

// Maps the declared MIME type to the file extensions we accept for it.
const ALLOWED: Record<string, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt', '.log'],
  'text/csv': ['.csv'],
  'application/zip': ['.zip'],
  'application/x-zip-compressed': ['.zip'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
};

// The browser-provided MIME type is not trusted, so check the file signature too.
function hasExpectedSignature(mime: string, buffer: Buffer): boolean {
  if (mime === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  if (mime === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === 'image/gif') return buffer.subarray(0, 4).toString('latin1') === 'GIF8';
  if (mime === 'image/webp') {
    return buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP';
  }
  if (mime === 'application/pdf') return buffer.subarray(0, 4).toString('latin1') === '%PDF';
  if (mime.includes('zip') || mime.endsWith('wordprocessingml.document') || mime.endsWith('spreadsheetml.sheet')) {
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  return true; // plain text/csv have no reliable signature
}

interface AttachmentIssueRow extends RawIssue {
  issue_id: number;
  stored_name: string;
  filename: string;
  mime_type: string;
}

@Injectable()
export class AttachmentsService {
  constructor(private readonly db: DatabaseService) {}

  async upload(issueId: number, user: AuthUser, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('A file is required');
    const issue = await this.findIssue(issueId);
    assertCanView(issue, user);
    if (!canEditIssue(issue, user)) {
      throw new ForbiddenException('This issue can no longer be edited');
    }
    const [attachment] = await this.uploadMany(issueId, [file], user.id);
    return attachment;
  }

  // Used by the public ticket link, so uploadedBy is null when no signed-in user exists.
  async uploadMany(issueId: number, files: Express.Multer.File[], uploadedBy: number | null) {
    if (!files.length) throw new BadRequestException('At least one file is required');
    // Validate every file before writing anything, so a bad file does not leave a partial batch.
    const validated = files.map((file) => ({ file, ...this.validate(file) }));

    const directory = resolve(config.uploadDir);
    await mkdir(directory, { recursive: true });

    return this.db.transaction(async (client) => {
      const written: string[] = [];
      const attachments = [];
      try {
        for (const { file, displayName, extension } of validated) {
          const storedName = `${randomUUID()}${extension}`;
          const path = join(directory, storedName);
          await writeFile(path, file.buffer, { flag: 'wx' });
          written.push(path);

          const { rows } = await client.query(
            `INSERT INTO attachments (issue_id, filename, stored_name, mime_type, size_bytes, uploaded_by)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, filename, mime_type AS "mimeType", size_bytes AS "sizeBytes", created_at AS "createdAt"`,
            [issueId, displayName, storedName, file.mimetype, file.size, uploadedBy],
          );
          await client.query(
            `INSERT INTO issue_history (issue_id, actor_id, action, field, to_value)
             VALUES ($1, $2, 'attachment_added', 'attachment', $3)`,
            [issueId, uploadedBy, displayName],
          );
          attachments.push(rows[0]);
        }
        return attachments;
      } catch (error) {
        await Promise.all(written.map((path) => unlink(path).catch(() => undefined)));
        throw error;
      }
    });
  }

  private validate(file: Express.Multer.File) {
    const displayName = basename(file.originalname).replace(/[\u0000-\u001f]/g, '').slice(0, 200);
    const extension = extname(displayName).toLowerCase();
    const allowedExtensions = ALLOWED[file.mimetype];
    if (!allowedExtensions?.includes(extension)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype} ${extension}`);
    }
    if (!file.size) throw new BadRequestException('The file is empty');
    if (!hasExpectedSignature(file.mimetype, file.buffer)) {
      throw new BadRequestException('File content does not match its declared type');
    }
    return { displayName, extension };
  }

  async getDownload(issueId: number, attachmentId: number, user: AuthUser) {
    const { rows } = await this.db.query<AttachmentIssueRow>(
      `SELECT at.stored_name, at.filename, at.mime_type, i.id AS issue_id, i.requester_id, i.status
       FROM attachments at JOIN issues i ON i.id = at.issue_id
       WHERE at.id = $1 AND at.issue_id = $2`,
      [attachmentId, issueId],
    );
    const attachment = rows[0];
    if (!attachment) throw new NotFoundException('Attachment not found');
    assertCanView(attachment, user);

    const root = resolve(config.uploadDir);
    const path = resolve(root, attachment.stored_name);
    if (!path.startsWith(root + sep)) throw new NotFoundException('Attachment not found');
    return { path, filename: attachment.filename, mimeType: attachment.mime_type };
  }

  private async findIssue(id: number): Promise<RawIssue> {
    const { rows } = await this.db.query<RawIssue>(
      'SELECT id, requester_id, status FROM issues WHERE id = $1',
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Issue not found');
    return rows[0];
  }
}
