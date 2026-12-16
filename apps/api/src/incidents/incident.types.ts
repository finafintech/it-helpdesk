export const SYSTEM_EFFECTS = ['none', 'degraded', 'partial_outage', 'full_outage'] as const;
export const CUSTOMER_EFFECTS = ['none', 'minor', 'major', 'critical'] as const;
export const RELATED_TEAMS = ['finance', 'manager', 'accounting', 'it'] as const;
export const REPORT_STATUSES = ['draft', 'investigating', 'closed'] as const;
export const INCIDENT_TYPES = [
  'operations',
  'customer',
  'system',
  'security',
  'compliance',
  'accident',
  'external',
  'internal',
  'other',
] as const;
export const IMPACT_LEVELS = ['low', 'medium', 'high', 'highest'] as const;
export const REPUTATION_IMPACTS = [
  'customer',
  'media',
  'partners',
  'departments',
  'shareholders',
  'employees',
  'management',
  'none',
] as const;

export type SystemEffect = (typeof SYSTEM_EFFECTS)[number];
export type CustomerEffect = (typeof CUSTOMER_EFFECTS)[number];
export type RelatedTeam = (typeof RELATED_TEAMS)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type IncidentType = (typeof INCIDENT_TYPES)[number];
export type ImpactLevel = (typeof IMPACT_LEVELS)[number];
export type ReputationImpact = (typeof REPUTATION_IMPACTS)[number];
