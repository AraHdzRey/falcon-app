import type { FalconRole, SessionUser } from './auth';
import type { DirectoryEntry } from './sync';

export interface DirectoryFilters {
  search?: string;
  area?: string;
}

export interface NewsFilters {
  search?: string;
}

export interface CollaboratorView {
  id: number;
  employeeNumber: string;
  name: string;
  email: string | null;
  position: string | null;
  area: string | null;
  active: boolean;
  userActive: boolean;
  role: FalconRole;
  updatedAt: string;
}

export interface ProfileView extends CollaboratorView {
  userId: number;
}

export interface CollaboratorInput {
  employeeNumber: string;
  name: string;
  email: string | null;
  position: string | null;
  area: string | null;
  role: FalconRole;
  passwordHash: string;
}

export interface CollaboratorUpdate {
  name: string;
  email: string | null;
  position: string | null;
  area: string | null;
  role: FalconRole;
}

export interface NewsView {
  id: string;
  title: string;
  body: string;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintCategoryView {
  code: string;
  name: string;
}

export interface AdminComplaintCategoryView {
  id: number;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateComplaintCategoryInput {
  code: string;
  name: string;
}

export interface UpdateComplaintCategoryInput {
  name?: string;
  active?: boolean;
}

export type CategoryMutationResult =
  | { status: 'ok'; value: AdminComplaintCategoryView }
  | { status: 'conflict' | 'not_found' | 'last_active' };

export type ComplaintType = 'QUEJA' | 'SUGERENCIA' | 'INCIDENCIA';

export type ComplaintSeverity = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export type ComplaintStatusCode =
  | 'RECEIVED'
  | 'UNDER_REVIEW'
  | 'RESOLVED'
  | 'CLOSED';

export interface ComplaintSubmitterView {
  userId: number;
  employeeNumber: string;
  name: string;
  email: string | null;
  area: string | null;
  position: string | null;
}

export interface ComplaintView {
  id: string;
  folio: string;
  type: ComplaintType | null;
  category: ComplaintCategoryView;
  reportedSeverity: ComplaintSeverity | null;
  severity: ComplaintSeverity | null;
  status: ComplaintCategoryView;
  anonymous: boolean;
  subject: string;
  description: string;
  followUpNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  submitter: ComplaintSubmitterView | null;
}

export interface CreateComplaintInput {
  type: ComplaintType;
  categoryCode: string;
  severity: ComplaintSeverity;
  subject: string;
  description: string;
}

export interface CreatedComplaintSummary {
  id: string;
  folio: string;
  type: ComplaintType;
  reportedSeverity: ComplaintSeverity;
  severity: ComplaintSeverity;
  status: ComplaintStatusCode;
  createdAt: string;
}

export interface ComplaintTrackingView {
  folio: string;
  type: ComplaintType | null;
  reportedSeverity: ComplaintSeverity | null;
  severity: ComplaintSeverity | null;
  status: string;
  statusName: string;
  followUpNote: string | null;
  updatedAt: string;
  resolvedAt: string | null;
  remitenteUsuarioId: number | null;
}

export interface ComplaintFilters {
  status?: ComplaintStatusCode;
  severity?: ComplaintSeverity;
  type?: ComplaintType;
  category?: string;
  from?: string;
  to?: string;
}

export interface ComplaintsSummary {
  bySeverity: Record<ComplaintSeverity, number>;
  byStatus: Record<ComplaintStatusCode, number>;
}

export interface ComplaintStatusUpdate {
  statusCode?: ComplaintStatusCode;
  severity?: ComplaintSeverity;
  followUpNote?: string | null;
}

export interface ComplaintReportExportDetails {
  scope: 'single' | 'summary';
  complaintId?: string | null;
  folio?: string;
  filters?: ComplaintFilters;
  totalItems: number;
}

export interface AuditView {
  id: string;
  event: string;
  actorEmployeeNumber: string | null;
  entity: string;
  entityId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export type MutationResult<T> =
  | { status: 'ok'; value: T }
  | { status: 'not_found' | 'conflict' | 'self_action' | 'last_admin' };

export interface AreaComplaintMetric {
  area: string;
  total: number;
  active: number;
  highOrCritical: number;
}

export interface AdminDashboardSummary {
  news: { published: number; retired: number };
  complaints: { total: number; categories: { code: string; name: string; count: number }[];
    byArea: AreaComplaintMetric[];
    responseTime: { averageMinutes: null; sampleSize: 0; definition: string };
    businessDeadline: { provisional: true; active: number; overdue: number; within: number; nextDueAt: string | null; asOf: string };
    open: number; inProgress: number; resolved: number; closed: number;
    severity: { low: number; medium: number; high: number; critical: number; unclassified: number } };
  directory: { active: number };
}

export interface ModulesRepository {
  getAdminDashboard(): Promise<AdminDashboardSummary>;
  listDirectory(filters: DirectoryFilters): Promise<DirectoryEntry[]>;
  getProfile(userId: number): Promise<ProfileView | null>;
  listCollaborators(page: number, pageSize: number): Promise<{
    items: CollaboratorView[];
    total: number;
  }>;
  createCollaborator(
    input: CollaboratorInput,
    actor: SessionUser,
  ): Promise<MutationResult<CollaboratorView>>;
  updateCollaborator(
    id: number,
    input: CollaboratorUpdate,
    actor: SessionUser,
  ): Promise<MutationResult<CollaboratorView>>;
  deactivateCollaborator(
    id: number,
    actor: SessionUser,
  ): Promise<MutationResult<CollaboratorView>>;
  reactivateCollaborator(
    id: number,
    actor: SessionUser,
  ): Promise<MutationResult<CollaboratorView>>;
  listNews(filters?: NewsFilters): Promise<NewsView[]>;
  getNews(id: string): Promise<NewsView | null>;
  createNews(
    input: { title: string; body: string },
    actor: SessionUser,
  ): Promise<NewsView>;
  updateNews(
    id: string,
    input: { title: string; body: string },
    actor: SessionUser,
  ): Promise<NewsView | null>;
  deactivateNews(
    id: string,
    actor: SessionUser,
  ): Promise<NewsView | null>;
  listComplaintCategories(): Promise<ComplaintCategoryView[]>;
  listAllComplaintCategories(): Promise<AdminComplaintCategoryView[]>;
  createComplaintCategory(
    input: CreateComplaintCategoryInput,
    actor: SessionUser,
  ): Promise<CategoryMutationResult>;
  updateComplaintCategory(
    id: number,
    input: UpdateComplaintCategoryInput,
    actor: SessionUser,
  ): Promise<CategoryMutationResult>;
  createComplaint(
    input: CreateComplaintInput,
    actor: SessionUser,
  ): Promise<MutationResult<CreatedComplaintSummary>>;
  listMyComplaints(
    userId: number,
    page: number,
    pageSize: number,
  ): Promise<{
    items: ComplaintView[];
    total: number;
  }>;
  getComplaintByFolio(folio: string): Promise<ComplaintTrackingView | null>;
  trackComplaint(folio: string): Promise<ComplaintTrackingView | null>;
  listComplaints(
    page: number,
    pageSize: number,
    filters?: ComplaintFilters,
  ): Promise<{
    items: ComplaintView[];
    total: number;
    summary: ComplaintsSummary;
  }>;
  getComplaint(id: string): Promise<ComplaintView | null>;
  updateComplaintStatus(
    id: string,
    input: ComplaintStatusUpdate,
    actor: SessionUser,
  ): Promise<MutationResult<ComplaintView>>;
  recordComplaintReportExport(
    actor: SessionUser,
    details: ComplaintReportExportDetails,
  ): Promise<void>;
  listAudit(
    page: number,
    pageSize: number,
    scope?: 'full' | 'technical',
  ): Promise<{
    items: AuditView[];
    total: number;
  }>;
}
