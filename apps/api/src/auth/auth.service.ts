import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module';
import { parse } from '../common/validate';
import { verifyPassword } from './password';
import type { AuthUser } from '../users/user.types';

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

interface UserRow extends AuthUser {
  password_hash: string;
}

@Injectable()
export class AuthService {
  // In-memory throttle: enough for one API instance; move to Redis if the API scales out.
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  async login(body: unknown, ip: string) {
    const { email, password } = parse(loginSchema, body);
    const key = `${ip}:${email.toLowerCase()}`;
    this.checkThrottle(key);

    const { rows } = await this.db.query<UserRow>(
      'SELECT id, email, name, role, password_hash FROM users WHERE lower(email) = lower($1) AND is_active = true',
      [email],
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      this.recordFailure(key);
      throw new UnauthorizedException('Invalid email or password');
    }

    this.attempts.delete(key);
    const token = await this.jwt.signAsync({ sub: user.id });
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    };
  }

  private checkThrottle(key: string) {
    const entry = this.attempts.get(key);
    if (entry && entry.resetAt > Date.now() && entry.count >= 5) {
      throw new UnauthorizedException('Too many login attempts. Try again later.');
    }
  }

  private recordFailure(key: string) {
    const now = Date.now();
    if (this.attempts.size > 1000) {
      for (const [k, v] of this.attempts) if (v.resetAt <= now) this.attempts.delete(k);
    }
    const entry = this.attempts.get(key);
    if (!entry || entry.resetAt <= now) {
      this.attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      entry.count += 1;
    }
  }
}
