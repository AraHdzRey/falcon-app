import { fetchAdminComplaints, getComplaintPdfUrl } from '../../api/client';
import { statusCodesForGroup, type AdminComplaintFilters, type AdminComplaintsResponse, type AdminViewFilters, type ComplaintRecord } from './model';

/** Conserva el contrato HTTP: cada filtro enviado tiene un solo estado interno. */
export const apiFiltersForView = (filters: AdminViewFilters): AdminComplaintFilters[] => {
  const { status, ...rest } = filters;
  return status ? statusCodesForGroup(status).map((code) => ({ ...rest, status: code })) : [rest];
};

const timestampParts = (value: string): [number, number] => {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/i);
  if (!match) return [Date.parse(value) || 0, 0];
  const fraction = (match[3] ?? '').padEnd(6, '0');
  const rawOffset = match[4] ?? 'Z';
  const offset = /^[+-]\d{2}$/.test(rawOffset) ? `${rawOffset}:00` : /^[+-]\d{4}$/.test(rawOffset) ? `${rawOffset.slice(0, 3)}:${rawOffset.slice(3)}` : rawOffset;
  return [Date.parse(`${match[1]}T${match[2]}.${fraction.slice(0, 3)}${offset}`) || 0, Number(fraction.slice(3, 6))];
};

const compareCases = (a: ComplaintRecord, b: ComplaintRecord): number => {
  const [aMs, aMicro] = timestampParts(a.createdAt);
  const [bMs, bMicro] = timestampParts(b.createdAt);
  return bMs - aMs || bMicro - aMicro || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
};

/** La bandeja actual muestra únicamente la primera página de 50 resultados. */
export const fetchAdminComplaintsForView = async (
  token: string,
  filters: AdminViewFilters,
  fetchPage: typeof fetchAdminComplaints = fetchAdminComplaints,
): Promise<AdminComplaintsResponse> => {
  const requests = apiFiltersForView(filters);
  const pages = await Promise.all(requests.map((filter) => fetchPage(token, filter, 1, 50)));
  if (pages.length === 1) return pages[0]!;
  const [first, second] = pages;
  if (!first || !second) throw new Error('No se pudo cargar la bandeja completa.');
  if (pages.some((page, index) => page.items.some((item) => item.status.code !== requests[index]?.status))) {
    throw new Error('La API devolvió un estado que no corresponde al filtro.');
  }
  const all = [...first.items, ...second.items];
  if (new Set(all.map((item) => item.id)).size !== all.length) {
    throw new Error('Los estados cambiaron durante la consulta. Actualiza la bandeja.');
  }
  const bySeverity = { ...first.summary.bySeverity };
  for (const key of Object.keys(bySeverity) as (keyof typeof bySeverity)[]) bySeverity[key] += second.summary.bySeverity[key];
  const byStatus = { ...first.summary.byStatus };
  for (const key of Object.keys(byStatus) as (keyof typeof byStatus)[]) byStatus[key] += second.summary.byStatus[key];
  return { items: all.sort(compareCases).slice(0, 50), total: first.total + second.total,
    page: 1, pageSize: 50, summary: { bySeverity, byStatus } };
};

/** Exporta por separado cada estado, sin insertar el JWT en la URL. */
export const exportComplaintPdfsForView = async (
  token: string,
  filters: AdminViewFilters,
  exportOne: (url: string, token: string) => Promise<void>,
): Promise<void> => {
  for (const apiFilters of apiFiltersForView(filters)) {
    await exportOne(getComplaintPdfUrl({ scope: 'summary', filters: apiFilters }), token);
  }
};
