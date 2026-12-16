export type Role = 'requester' | 'pjowner' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: Role;
}

// Accounts created by the local demo seed. Hidden when NODE_ENV=production.
export const DEMO_EMAILS = ['admin@example.com', 'agent@example.com', 'requester@example.com'];
