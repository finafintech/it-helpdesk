import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { parse, isUniqueViolation } from '../common/validate';
import { hashPassword } from '../auth/password';
import { DEMO_EMAILS, type AuthUser } from './user.types';
import { config } from '../config';

const fields = {
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).toLowerCase(),
  role: z.enum(['requester', 'pjowner', 'admin']),
};
const createSchema = z.object({ ...fields, password: z.string().min(12).max(200) });
const updateSchema = z.object({ ...fields, isActive: z.boolean() }).partial()
  .refine(value => Object.keys(value).length > 0, 'No fields to update');
const columns = 'id, name, email, role, is_active AS "isActive", created_at AS "createdAt"';

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  async list() {
    if (config.isProduction) {
      return (await this.db.query(`SELECT ${columns} FROM users WHERE lower(email) <> ALL($1::text[]) ORDER BY name, id`, [DEMO_EMAILS])).rows;
    }
    return (await this.db.query(`SELECT ${columns} FROM users ORDER BY name, id`)).rows;
  }

  async create(body: unknown) {
    const input = parse(createSchema, body);
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.db.transaction(async client => {
        // Serialize admin writes to protect case-insensitive emails and the last active admin.
        await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
        const duplicate = await client.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [input.email]);
        if (duplicate.rows.length) throw new ConflictException('That email is already in use');
        const result = await client.query(
          `INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, $3, $4) RETURNING ${columns}`,
          [input.name, input.email, input.role, passwordHash],
        );
        return result.rows[0];
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('That email is already in use');
      throw error;
    }
  }

  async update(id: number, actor: AuthUser, body: unknown) {
    const input = parse(updateSchema, body);
    if (id === actor.id && (input.isActive === false || (input.role && input.role !== 'admin'))) {
      throw new BadRequestException('You cannot deactivate your own account or remove your admin role');
    }
    // try {
      return await this.db.transaction(async client => {
        await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
        const current = (await client.query('SELECT role, is_active FROM users WHERE id = $1', [id])).rows[0];
        if (!current) throw new NotFoundException('User not found');
        if (current.role === 'admin' && current.is_active && (input.isActive === false || (input.role && input.role !== 'admin'))) {
          const admins = await client.query("SELECT id FROM users WHERE role = 'admin' AND is_active = true AND id <> $1", [id]);
          if (!admins.rows.length) throw new BadRequestException('At least one active administrator is required');
        }
        if (input.email !== undefined) {
          const duplicate = await client.query('SELECT 1 FROM users WHERE lower(email) = lower($1) AND id <> $2', [input.email, id]);
          if (duplicate.rows.length) throw new ConflictException('That email is already in use');
        }
        const params: unknown[] = [];
        const sets = Object.entries(input).map(([key, value]) => {
          params.push(value);
          return `${key === 'isActive' ? 'is_active' : key} = $${params.length}`;
        });
        params.push(id);
        return (await client.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING ${columns}`, params)).rows[0];
      });
    // } catch (error) {
    //   if (isUniqueViolation(error)) throw new ConflictException('That email is already in use');
    //   throw error;
    // }
  }
}
