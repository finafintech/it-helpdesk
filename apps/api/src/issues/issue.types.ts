export const STATUSES = [
  'draft',
  'submitted',
  'in_review',
  'in_progress',
  'waiting',
  'resolved',
  'closed',
  'cancelled',
] as const;
export type Status = (typeof STATUSES)[number];

export const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ENVIRONMENTS = ['production', 'uat'] as const;
export type Environment = string;

export type Project = string;

// Who may move an issue from one status to another. Requesters cannot change status in the MVP.
const TRANSITIONS: Record<Status, readonly Status[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['in_review', 'in_progress', 'cancelled'],
  in_review: ['in_progress', 'waiting', 'cancelled'],
  in_progress: ['waiting', 'resolved', 'cancelled'],
  waiting: ['in_progress', 'resolved', 'cancelled'],
  resolved: ['closed'],
  closed: [],
  cancelled: [],
};

export function canTransition(from: Status, to: Status): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

export interface RawIssue {
  id: number;
  requester_id: number;
  status: Status;
}
