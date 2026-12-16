import type { Environment, IssueStatus, Priority } from '~/types';

export type BadgeColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral';

export const STATUS_META: Record<IssueStatus, { label: string; color: BadgeColor; icon: string }> = {
  draft: { label: 'Draft', color: 'neutral', icon: 'i-lucide-file-pen-line' },
  submitted: { label: 'Submitted', color: 'neutral', icon: 'i-lucide-circle-dashed' },
  in_review: { label: 'In review', color: 'info', icon: 'i-lucide-search' },
  in_progress: { label: 'In progress', color: 'primary', icon: 'i-lucide-loader-circle' },
  waiting: { label: 'Waiting', color: 'warning', icon: 'i-lucide-clock' },
  resolved: { label: 'Resolved', color: 'success', icon: 'i-lucide-check-circle-2' },
  closed: { label: 'Closed', color: 'neutral', icon: 'i-lucide-archive' },
  cancelled: { label: 'Cancelled', color: 'error', icon: 'i-lucide-x-circle' },
};

export const PRIORITY_META: Record<Priority, { label: string; color: BadgeColor; icon: string }> = {
  low: { label: 'Low', color: 'neutral', icon: 'i-lucide-arrow-down' },
  medium: { label: 'Medium', color: 'info', icon: 'i-lucide-minus' },
  high: { label: 'High', color: 'warning', icon: 'i-lucide-arrow-up' },
  critical: { label: 'Critical', color: 'error', icon: 'i-lucide-flame' },
};

export const ENVIRONMENT_META: Record<Environment, { label: string }> = {
  production: { label: 'Production' },
  uat: { label: 'UAT' },
};

export const ENVIRONMENT_OPTIONS = (Object.keys(ENVIRONMENT_META) as Environment[]).map((value) => ({
  label: ENVIRONMENT_META[value].label,
  value,
}));

export const STATUS_ORDER: IssueStatus[] = [
  'draft',
  'submitted',
  'in_review',
  'in_progress',
  'waiting',
  'resolved',
  'closed',
  'cancelled',
];

// Mirrors the API transition table. The API remains the source of truth.
export const NEXT_STATUSES: Record<IssueStatus, IssueStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['in_review', 'in_progress', 'cancelled'],
  in_review: ['in_progress', 'waiting', 'cancelled'],
  in_progress: ['waiting', 'resolved', 'cancelled'],
  waiting: ['in_progress', 'resolved', 'cancelled'],
  resolved: ['closed'],
  closed: [],
  cancelled: [],
};

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function roleLabel(role: string | undefined): string {
  if (role === 'admin') return 'Administrator';
  if (role === 'pjowner') return 'Project owner';
  return 'Requester';
}

export function apiErrorMessage(error: unknown): string {
  const data = (error as { data?: { message?: string | string[] } })?.data;
  if (Array.isArray(data?.message)) return data.message.join(', ');
  if (data?.message) return data.message;
  const message = (error as { message?: string })?.message;
  return message || 'Something went wrong. Please try again.';
}
