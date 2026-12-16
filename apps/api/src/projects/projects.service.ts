import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { isUniqueViolation, parse } from '../common/validate';

const nameSchema = z.object({ name: z.string().trim().min(2).max(80) });

const projectUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    isActive: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'No fields to update' });

const environmentUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    isActive: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'No fields to update' });

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

@Injectable()
export class ProjectsService {
  constructor(private readonly db: DatabaseService) {}

  async list(includeInactive: boolean) {
    const [projects, environments] = await Promise.all([
      this.db.query<{ key: string; name: string; isActive: boolean }>(
        `SELECT key, name, is_active AS "isActive" FROM projects
         ${includeInactive ? '' : 'WHERE is_active = true'} ORDER BY name`,
      ),
      this.db.query<{ id: number; project: string; key: string; name: string; isActive: boolean }>(
        `SELECT id, project, key, name, is_active AS "isActive" FROM project_environments
         ${includeInactive ? '' : 'WHERE is_active = true'} ORDER BY name`,
      ),
    ]);

    return projects.rows.map((project) => ({
      ...project,
      environments: environments.rows.filter((environment) => environment.project === project.key),
    }));
  }

  async createProject(body: unknown) {
    const input = parse(nameSchema, body);
    const key = slugify(input.name);
    if (!key) throw new BadRequestException('Enter a valid project name');

    // try {
      const { rows } = await this.db.query(
        `INSERT INTO projects (key, name) VALUES ($1, $2)
         RETURNING key, name, is_active AS "isActive"`,
        [key, input.name],
      );
      return { ...rows[0], environments: [] };
    // } catch (error) {
    //   if (isUniqueViolation(error)) throw new ConflictException('That project already exists');
    //   throw error;
    // }
  }

  async updateProject(key: string, body: unknown) {
    const input = parse(projectUpdateSchema, body);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (input.name !== undefined) {
      params.push(input.name);
      sets.push(`name = $${params.length}`);
    }
    if (input.isActive !== undefined) {
      params.push(input.isActive);
      sets.push(`is_active = $${params.length}`);
    }

    params.push(key);
    try {
      const { rows } = await this.db.query(
        `UPDATE projects SET ${sets.join(', ')} WHERE key = $${params.length}
         RETURNING key, name, is_active AS "isActive"`,
        params,
      );
      if (!rows[0]) throw new NotFoundException('Project not found');
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('That project name already exists');
      throw error;
    }
  }

  async createEnvironment(project: string, body: unknown) {
    const input = parse(nameSchema, body);
    const key = slugify(input.name);
    if (!key) throw new BadRequestException('Enter a valid environment name');
    await this.assertActiveProject(project);

    try {
      const { rows } = await this.db.query(
        `INSERT INTO project_environments (project, key, name) VALUES ($1, $2, $3)
         RETURNING id, project, key, name, is_active AS "isActive"`,
        [project, key, input.name],
      );
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('That environment already exists for this project');
      throw error;
    }
  }

  async updateEnvironment(id: number, body: unknown) {
    const input = parse(environmentUpdateSchema, body);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (input.name !== undefined) {
      params.push(input.name);
      sets.push(`name = $${params.length}`);
    }
    if (input.isActive !== undefined) {
      params.push(input.isActive);
      sets.push(`is_active = $${params.length}`);
    }

    params.push(id);
    try {
      const { rows } = await this.db.query(
        `UPDATE project_environments SET ${sets.join(', ')} WHERE id = $${params.length}
         RETURNING id, project, key, name, is_active AS "isActive"`,
        params,
      );
      if (!rows[0]) throw new NotFoundException('Environment not found');
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('That environment already exists for this project');
      throw error;
    }
  }

  private async assertActiveProject(key: string) {
    const { rows } = await this.db.query('SELECT 1 FROM projects WHERE key = $1 AND is_active = true', [key]);
    if (!rows.length) throw new BadRequestException('Project is invalid or inactive');
  }
}
