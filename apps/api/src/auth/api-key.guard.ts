import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { config } from '../config';

function matches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const path = (request.originalUrl ?? request.url ?? '').split('?')[0];

    // Container healthchecks must work without the shared key.
    if (path === '/api/v1/health' || path === '/health') return true;
    if (request.method === 'OPTIONS') return true;

    // Optional in development; required in production when API_HEADER_KEY is set.
    if (!config.isProduction || !config.apiHeaderKey) return true;

    const provided = request.headers['x-api-key'];
    if (typeof provided === 'string' && matches(provided, config.apiHeaderKey)) return true;
    throw new UnauthorizedException('Invalid API key');
  }
}
