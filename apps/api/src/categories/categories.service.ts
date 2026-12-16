import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { isUniqueViolation, parse } from '../common/validate';
import type { AuthUser } from '../users/user.types';

const categoryFields = {
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  ownerId: z.number().int().positive().nullable().optional(),
};

export const categorySchema = z.object({
  ...categoryFields,
  project: z.string().trim().min(1).max(80),
});

export const categoryUpdateSchema = z.object(categoryFields).partial().extend({
  isActive: z.boolean().optional(),
});

const SELECT =
  `SELECT c.id, c.name, c.project, c.description, c.owner_id AS "ownerId", u.name AS "ownerName", c.is_active AS "isActive", c.created_at AS "createdAt" FROM categories c LEFT JOIN users u ON u.id = c.owner_id`;

@Injectable()
export class CategoriesService {
  constructor(private readonly db: DatabaseService) {}

  async list(user: AuthUser, includeInactive: boolean, project?: string) {
    const showAll = includeInactive && user.role === 'admin';
    const where: string[] = [];
    const params: unknown[] = [];
    if (!showAll) where.push('c.is_active = true');
    if (project) {
      params.push(project);
      where.push(`c.project = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { rows } = await this.db.query(`${SELECT} ${whereSql} ORDER BY c.project, c.name`, params);
    return rows;
  }

  async create(body: unknown) {
    const input = parse(categorySchema, body);
    const project = await this.db.query('SELECT 1 FROM projects WHERE key = $1 AND is_active = true', [input.project]);
    if (!project.rows.length) throw new BadRequestException('Project is invalid or inactive');
    try {
      const { rows } = await this.db.query(
        `INSERT INTO categories (name, project, description, owner_id) VALUES ($1, $2, $3, $4)
         RETURNING id, name, project, description, owner_id AS "ownerId", is_active AS "isActive", created_at AS "createdAt"`,
        [input.name, input.project, input.description ?? null, input.ownerId ?? null],
      );
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('A category with that name already exists in this project');
      throw error;
    }
  }

  async update(id: number, body: unknown) {
    const input = parse(categoryUpdateSchema, body);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (input.name !== undefined) {
      params.push(input.name);
      sets.push(`name = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      sets.push(`description = $${params.length}`);
    }
    if (input.ownerId !== undefined) {
      params.push(input.ownerId);
      sets.push(`owner_id = $${params.length}`);
    }
    if (input.isActive !== undefined) {
      params.push(input.isActive);
      sets.push(`is_active = $${params.length}`);
    }
    if (!sets.length) throw new BadRequestException('No fields to update');

    params.push(id);
    try {
      const { rows } = await this.db.query(
        `UPDATE categories SET ${sets.join(', ')} WHERE id = $${params.length}
         RETURNING id, name, project, description, owner_id AS "ownerId", is_active AS "isActive", created_at AS "createdAt"`,
        params,
      );
      if (!rows[0]) throw new NotFoundException('Category not found');
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('A category with that name already exists in this project');
      throw error;
    }
  }
}
