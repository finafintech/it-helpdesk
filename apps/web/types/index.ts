export type Role = 'requester' | 'pjowner' | 'admin';

export type IssueStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'in_progress'
  | 'waiting'
  | 'resolved'
  | 'closed'
  | 'cancelled';

export type Priority = 'low' | 'medium' | 'high' | 'critical';

export type Environment = string;

export type Project = string;

export interface EnvironmentOption {
  id: number;
  project: Project;
  key: string;
  name: string;
  isActive: boolean;
}

export interface ProjectSummary {
  key: string;
  name: string;
  isActive: boolean;
  environments: EnvironmentOption[];
}

export type JiraSyncStatus = 'not_requested' | 'pending' | 'synced' | 'failed';

export type SystemEffect = 'none' | 'degraded' | 'partial_outage' | 'full_outage';
export type CustomerEffect = 'none' | 'minor' | 'major' | 'critical';
export type RelatedTeam = 'finance' | 'manager' | 'accounting' | 'it';
export type ReportStatus = 'draft' | 'investigating' | 'closed';
export type IncidentType =
  | 'operations'
  | 'customer'
  | 'system'
  | 'security'
  | 'compliance'
  | 'accident'
  | 'external'
  | 'internal'
  | 'other';
export type ImpactLevel = 'low' | 'medium' | 'high' | 'highest';
export type ReputationImpact =
  | 'customer'
  | 'media'
  | 'partners'
  | 'departments'
  | 'shareholders'
  | 'employees'
  | 'management'
  | 'none';
export type ImpactArea = 'customer' | 'operations' | 'finance' | 'system' | 'network' | 'compliance';
export interface IncidentImpactEntry {
  impact: string;
  scope: string;
}
export type IncidentImpactAssessment = Partial<Record<ImpactArea, IncidentImpactEntry>>;

export interface Incident {
  id: number;
  reference: string;
  project: Project;
  projectName: string;
  title: string;
  startedAt: string;
  endedAt: string | null;
  systemEffect: SystemEffect;
  customerEffect: CustomerEffect;
  reportStatus: ReportStatus;
  incidentTypes: IncidentType[];
  impactLevel: ImpactLevel;
  reputationImpacts: ReputationImpact[];
  hasCost: boolean;
  costAmount: number | null;
  notes: string | null;
  preventionNotes: string | null;
  impactAssessment: IncidentImpactAssessment;
  relatedTeams: RelatedTeam[];
  acknowledgements: string[];
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}


export interface JiraAvailability {
  project: Project;
  available: boolean;
  projectKey: string | null;
}

export interface JiraEncryptionKeyStatus {
  configured: boolean;
  source: 'settings' | 'environment' | null;
  updatedAt: string | null;
}

export interface JiraSettings {
  project: Project;
  baseUrl: string | null;
  projectKey: string | null;
  issueType: string | null;
  authType: 'basic' | 'bearer' | null;
  authEmail: string | null;
  isEnabled: boolean;
  configured: boolean;
  updatedAt: string | null;
}

export interface MailSettings {
  configured: boolean;
  source: 'settings' | 'environment' | null;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  mailFrom: string;
  appUrl: string;
  hasPassword: boolean;
  updatedAt: string | null;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface Category {
  ownerId: number | null;
  ownerName: string | null;
  id: number;
  name: string;
  project: Project;
  description: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface IssueSummary {
  projectName: string;
  id: number;
  reference: string;
  subject: string;
  description: string;
  categoryId: number;
  categoryName: string;
  priority: Priority;
  environment: Environment;
  environmentName: string;
  project: Project;
  status: IssueStatus;
  requesterId: number;
  requesterName: string;
  requesterEmail: string;
  assigneeId: number | null;
  assigneeName: string | null;
  assigneeEmail: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  jiraIssueKey: string | null;
  jiraIssueUrl: string | null;
  jiraSyncStatus: JiraSyncStatus;
  jiraSyncError: string | null;
  jiraSyncedAt: string | null;
}

export interface Attachment {
  id: number;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedByName: string | null;
}

export interface HistoryEntry {
  id: number;
  action: string;
  field: string | null;
  fromValue: string | null;
  toValue: string | null;
  reason: string | null;
  createdAt: string;
  actorName: string | null;
}

export interface IssueComment {
  id: number;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface IssueDetail extends IssueSummary {
  attachments: Attachment[];
  history: HistoryEntry[];
  comments: IssueComment[];
}

export interface IntakeCategoryOption {
  id: number;
  name: string;
}

export interface IntakeView {
  projectName: string;
  reference: string;
  subject: string;
  description: string;
  categoryId: number;
  priority: Priority;
  environment: Environment;
  project: Project;
  requesterName: string;
  categories: IntakeCategoryOption[];
  environments: EnvironmentOption[];
  attachments: Attachment[];
}

export interface VendorView {
  projectName: string;
  reference: string;
  subject: string;
  description: string;
  status: IssueStatus;
  priority: Priority;
  environment: Environment;
  environmentName: string;
  project: Project;
  categoryName: string;
  requesterName: string;
  createdAt: string;
  updatedAt: string;
  attachments: Attachment[];
  comments: IssueComment[];
  allowedStatuses: IssueStatus[];
}

export interface CreatedShareLink {
  path: string;
  expiresAt?: string;
  vendorEnabled?: boolean;
  issueId?: number;
}

export type ShareTicketView =
  | ({ stage: 'intake' } & IntakeView)
  | {
      stage: 'waiting';
      reference: string;
      subject: string;
      requesterName: string;
      submittedAt: string;
    }
  | ({ stage: 'vendor' } & VendorView);

export interface Paginated<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface IssueCountBucket {
  key: string;
  label: string;
  count: number;
}

export interface IssueSummaryData {
  total: number;
  byStatus: IssueCountBucket[];
  byPriority: IssueCountBucket[];
  byProject: IssueCountBucket[];
  byCategory: IssueCountBucket[];
}
