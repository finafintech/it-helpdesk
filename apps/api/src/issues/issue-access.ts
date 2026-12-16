import { NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../users/user.types';
import type { RawIssue } from './issue.types';

export function canViewIssue(
  issue: Pick<RawIssue, 'requester_id' | 'status'>,
  user: AuthUser,
): boolean {
  if (user.role !== 'requester') return true;
  return issue.requester_id === user.id && issue.status !== 'draft';
}

export function canEditIssue(issue: Pick<RawIssue, 'requester_id' | 'status'>, user: AuthUser): boolean {
  if (issue.status === 'resolved' || issue.status === 'closed' || issue.status === 'cancelled') return false;
  if (user.role !== 'requester') return true;
  return issue.requester_id === user.id && issue.status === 'submitted';
}

// Hide existence instead of returning 403, so requesters cannot probe other people's issue ids.
export function assertCanView(
  issue: Pick<RawIssue, 'requester_id' | 'status'>,
  user: AuthUser,
): void {
  if (!canViewIssue(issue, user)) throw new NotFoundException('Issue not found');
}
