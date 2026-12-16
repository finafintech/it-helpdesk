import type {
  CustomerEffect,
  ImpactArea,
  ImpactLevel,
  IncidentType,
  RelatedTeam,
  ReportStatus,
  ReputationImpact,
  SystemEffect,
} from '~/types';
import type { BadgeColor } from './issue';

export const SYSTEM_EFFECT_META: Record<SystemEffect, { label: string; color: BadgeColor }> = {
  none: { label: 'No impact', color: 'neutral' },
  degraded: { label: 'Degraded performance', color: 'warning' },
  partial_outage: { label: 'Partial outage', color: 'error' },
  full_outage: { label: 'Full outage', color: 'error' },
};

export const CUSTOMER_EFFECT_META: Record<CustomerEffect, { label: string; color: BadgeColor }> = {
  none: { label: 'No impact', color: 'neutral' },
  minor: { label: 'Minor', color: 'info' },
  major: { label: 'Major', color: 'warning' },
  critical: { label: 'Critical', color: 'error' },
};

export const SYSTEM_EFFECT_OPTIONS = (Object.keys(SYSTEM_EFFECT_META) as SystemEffect[]).map((value) => ({
  label: SYSTEM_EFFECT_META[value].label,
  value,
}));

export const CUSTOMER_EFFECT_OPTIONS = (Object.keys(CUSTOMER_EFFECT_META) as CustomerEffect[]).map((value) => ({
  label: CUSTOMER_EFFECT_META[value].label,
  value,
}));

export const RELATED_TEAM_META: Record<RelatedTeam, { label: string }> = {
  finance: { label: 'Finance' },
  manager: { label: 'Manager' },
  accounting: { label: 'Accounting' },
  it: { label: 'IT' },
};

export const RELATED_TEAM_OPTIONS = (Object.keys(RELATED_TEAM_META) as RelatedTeam[]).map((value) => ({
  label: RELATED_TEAM_META[value].label,
  value,
}));

export const REPORT_STATUS_META: Record<ReportStatus, { label: string }> = {
  draft: { label: 'ສະບັບຮ່າງ (Draft)' },
  investigating: { label: 'ກຳລັງສືບສວນ (Investigating)' },
  closed: { label: 'ປິດເຫດການແລ້ວ (Closed)' },
};

export const REPORT_STATUS_OPTIONS = (Object.keys(REPORT_STATUS_META) as ReportStatus[]).map((value) => ({
  label: REPORT_STATUS_META[value].label,
  value,
}));

export const INCIDENT_TYPE_META: Record<IncidentType, { label: string }> = {
  operations: { label: 'ປະຕິບັດການ (Operations)' },
  customer: { label: 'ລູກຄ້າ (Customer)' },
  system: { label: 'ລະບົບ (System)' },
  security: { label: 'ຄວາມປອດໄພ (Security)' },
  compliance: { label: 'ບໍ່ປະຕິບັດຕາມລະບຽບ (Non-compliance)' },
  accident: { label: 'ອຸປະຕິເຫດ (Accident)' },
  external: { label: 'ສິ່ງແວດລ້ອມພາຍນອກ (External)' },
  internal: { label: 'ສິ່ງແວດລ້ອມພາຍໃນ (Internal)' },
  other: { label: 'ອື່ນໆ (Other)' },
};

export const INCIDENT_TYPE_OPTIONS = (Object.keys(INCIDENT_TYPE_META) as IncidentType[]).map((value) => ({
  label: INCIDENT_TYPE_META[value].label,
  value,
}));

export const IMPACT_LEVEL_META: Record<ImpactLevel, { label: string }> = {
  highest: { label: 'ຮ້າຍແຮງທີ່ສຸດ (Highest)' },
  high: { label: 'ສູງ (High)' },
  medium: { label: 'ປານກາງ (Medium)' },
  low: { label: 'ຕ່ຳ (Low)' },
};

export const IMPACT_LEVEL_OPTIONS = (Object.keys(IMPACT_LEVEL_META) as ImpactLevel[]).map((value) => ({
  label: IMPACT_LEVEL_META[value].label,
  value,
}));

export const REPUTATION_IMPACT_META: Record<ReputationImpact, { label: string }> = {
  customer: { label: 'ລູກຄ້າ (Customer)' },
  media: { label: 'ສື່ມວນສົນ (Media)' },
  partners: { label: 'ຄູ່ຮ່ວມງານ (Partners)' },
  departments: { label: 'ໜ່ວຍງານຕ່າງໆ (Departments)' },
  shareholders: { label: 'ຜູ້ຖືຮຸ້ນ (Shareholders)' },
  employees: { label: 'ພະນັກງານ (Employees)' },
  management: { label: 'ຫົວໜ້າສາຍງານ (Management)' },
  none: { label: 'ບໍ່ກະທົບ (No impact)' },
};

export const REPUTATION_IMPACT_OPTIONS = (Object.keys(REPUTATION_IMPACT_META) as ReputationImpact[]).map(
  (value) => ({
    label: REPUTATION_IMPACT_META[value].label,
    value,
  }),
);

export const IMPACT_AREA_META: Record<ImpactArea, { label: string; english: string }> = {
  customer: { label: 'ລູກຄ້າ', english: 'Customer' },
  operations: { label: 'ການປະຕິບັດງານ', english: 'Operations' },
  finance: { label: 'ການເງິນ', english: 'Finance' },
  system: { label: 'ລະບົບ ແລະ ຂໍ້ມູນ', english: 'System and data' },
  network: { label: 'ເຄືອຂ່າຍ/ອິນເຕີເນັດ', english: 'Network / Internet' },
  compliance: { label: 'ບໍ່ປະຕິບັດຕາມລະບຽບການ', english: 'Non-compliance' },
};

export const IMPACT_AREA_OPTIONS = (Object.keys(IMPACT_AREA_META) as ImpactArea[]).map((value) => ({
  value,
  ...IMPACT_AREA_META[value],
}));

export function emptyImpactAssessment(): Record<ImpactArea, { impact: string; scope: string }> {
  return Object.fromEntries(
    (Object.keys(IMPACT_AREA_META) as ImpactArea[]).map((area) => [area, { impact: '', scope: '' }]),
  ) as Record<ImpactArea, { impact: string; scope: string }>;
}

export function formatIncidentDuration(start: string, end: string | null): string {
  const endTime = end ? new Date(end).getTime() : Date.now();
  const minutes = Math.max(0, Math.round((endTime - new Date(start).getTime()) / 60000));
  if (!end) return `Ongoing · ${formatMinutes(minutes)} so far`;
  return formatMinutes(minutes);
}

function formatMinutes(total: number): string {
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatAmount(amount: number): string {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

export function toDateTimeLocal(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
