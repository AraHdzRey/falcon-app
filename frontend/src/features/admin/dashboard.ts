import { apiFetch, normalizeApiUrl } from '../../api/client';

export interface AreaComplaintMetric {
  area: string;
  total: number;
  active: number;
  highOrCritical: number;
}

export interface AreaChartBar extends AreaComplaintMetric {
  widthPercent: number;
  sharePercent: number;
  hasHighSeverity: boolean;
}

export interface AdminDashboardSummary {
  news: { published: number; retired: number };
  complaints: { total: number; categories: { code: string; name: string; count: number }[];
    byArea: AreaComplaintMetric[];
    responseTime: { averageMinutes: null; sampleSize: number; definition: string };
    businessDeadline: { provisional: true; active: number; overdue: number; within: number; nextDueAt: string | null; asOf: string };
    open: number; inProgress: number; resolved: number; closed: number;
    severity: { low: number; medium: number; high: number; critical: number; unclassified: number } };
  directory: { active: number };
}

export class DashboardError extends Error {
  constructor(public readonly kind: 'session' | 'permission' | 'network' | 'response') {
    super(kind);
  }
}

export function parseDashboardSummary(body: unknown): AdminDashboardSummary {
  if (!body || typeof body !== 'object' || !('summary' in body)) throw new DashboardError('response');
  const summary = body.summary as AdminDashboardSummary | null;
  if (!summary?.news || !summary.complaints?.severity || !summary.directory ||
      !Array.isArray(summary.complaints.categories) || !Array.isArray(summary.complaints.byArea) ||
      summary.complaints.responseTime?.averageMinutes !== null || summary.complaints.responseTime.sampleSize !== 0 ||
      typeof summary.complaints.responseTime.definition !== 'string' || summary.complaints.businessDeadline?.provisional !== true) throw new DashboardError('response');
  const values = [summary.news.published, summary.news.retired, summary.directory.active,
    summary.complaints.total, summary.complaints.open, summary.complaints.inProgress, summary.complaints.resolved, summary.complaints.closed,
    summary.complaints.businessDeadline.active, summary.complaints.businessDeadline.overdue, summary.complaints.businessDeadline.within,
    ...Object.values(summary.complaints.severity)];
  const severity = summary.complaints.severity;
  const validByArea = summary.complaints.byArea.every((item) =>
    typeof item?.area === 'string' && item.area.trim().length > 0 &&
    Number.isSafeInteger(item.total) && item.total >= 0 &&
    Number.isSafeInteger(item.active) && item.active >= 0 && item.active <= item.total &&
    Number.isSafeInteger(item.highOrCritical) && item.highOrCritical >= 0 && item.highOrCritical <= item.total);
  if (Object.keys(severity).length !== 5 || !['low', 'medium', 'high', 'critical', 'unclassified'].every((key) => key in severity) ||
      !values.every((value) => Number.isSafeInteger(value) && value >= 0) ||
      !summary.complaints.categories.every((item) => typeof item.code === 'string' && typeof item.name === 'string' && Number.isSafeInteger(item.count) && item.count >= 0) ||
      summary.complaints.categories.reduce((sum, item) => sum + item.count, 0) !== summary.complaints.total ||
      !validByArea ||
      summary.complaints.byArea.reduce((sum, item) => sum + item.total, 0) !== summary.complaints.total ||
      summary.complaints.businessDeadline.overdue + summary.complaints.businessDeadline.within !== summary.complaints.businessDeadline.active ||
      Number.isNaN(Date.parse(summary.complaints.businessDeadline.asOf)) ||
      (summary.complaints.businessDeadline.nextDueAt !== null && Number.isNaN(Date.parse(summary.complaints.businessDeadline.nextDueAt)))) throw new DashboardError('response');
  return summary;
}

export const buildAreaChartBars = (
  byArea: readonly AreaComplaintMetric[],
  totalComplaints: number,
): AreaChartBar[] => {
  const maxTotal = byArea.reduce((max, item) => Math.max(max, item.total), 0);
  return byArea.map((item) => ({
    area: item.area,
    total: item.total,
    active: item.active,
    highOrCritical: item.highOrCritical,
    widthPercent: maxTotal > 0 ? Math.round((item.total / maxTotal) * 100) : 0,
    sharePercent: totalComplaints > 0 ? Math.round((item.total / totalComplaints) * 100) : 0,
    hasHighSeverity: item.highOrCritical > 0,
  }));
};

export async function fetchAdminDashboard(token: string): Promise<AdminDashboardSummary> {
  let response: Response;
  try {
    response = await apiFetch(`${normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL)}/admin/dashboard`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch { throw new DashboardError('network'); }
  if (response.status === 401) throw new DashboardError('session');
  if (response.status === 403) throw new DashboardError('permission');
  if (!response.ok) throw new DashboardError('response');
  try { return parseDashboardSummary(await response.json()); }
  catch { throw new DashboardError('response'); }
}

export const canShowAdminDashboard = (role: string): boolean => role === 'administrador';

/** Agrupa sólo para presentación; no modifica los conteos originales. */
export const visibleComplaintCounts = (complaints: AdminDashboardSummary['complaints']) => ({
  open: complaints.open,
  inReview: complaints.inProgress + complaints.resolved,
  closed: complaints.closed,
});
