import {
  isValidCollaboratorId,
  validateCollaboratorForm,
  validateCreateCollaboratorForm,
  type AdminCollaborator,
  type AdminCollaboratorsPage,
  type CollaboratorForm,
  type CreateCollaboratorForm,
} from '../features/administration/model';
import { projectDirectory, type DirectoryApiEntry } from '../features/directory/model';
import {
  normalizeFolioInput,
  validateComplaintForm,
  type AdminComplaintFilters,
  type AdminComplaintsResponse,
  type ComplaintCategory,
  type ComplaintPdfRequest,
  type ComplaintRecord,
  type ComplaintSeverity,
  type ComplaintStatusCode,
  type ComplaintsSummary,
  type ComplaintTrackingResult,
  type ComplaintType,
  type CreateComplaintPayload,
  type CreatedComplaintSummary,
  type PaginatedComplaintsResponse,
  type UpdateAdminComplaintPayload,
} from '../features/complaints/model';
import {
  adaptNewsItem,
  normalizeNewsSearch,
  validateNewsForm,
  type NewsApiItem,
  type NewsFormInput,
} from '../features/news/model';
import type {
  NewsItem,
  OperationResult,
  OutboxOperation,
  SyncSnapshot,
} from '../sync/types';

export interface FalconUser {
  id: number;
  collaboratorId: number;
  employeeNumber: string;
  name: string;
  role: string;
}

export interface FalconSession {
  token: string;
  expiresIn: number;
  user: FalconUser;
}

const validPort = (value: string): boolean => /^\d{1,5}$/.test(value) && Number(value) > 0 && Number(value) <= 65535;

export const normalizeApiUrl = (value: string | undefined): string => {
  const input = value?.trim();
  if (!input) throw new Error('Configura EXPO_PUBLIC_API_URL con la dirección de la API.');
  const https = /^https:\/\/([^\/:?#@]+)(?::(\d+))?\/?$/i.exec(input);
  if (https) {
    const host = https[1]!.toLowerCase();
    const labels = host.split('.');
    const validHost = host.length <= 253 && labels.length >= 2 && labels.every((label) =>
      label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) &&
      /^[a-z](?:[a-z0-9-]*[a-z0-9])?$/.test(labels[labels.length - 1]!);
    if (validHost && (!https[2] || validPort(https[2]))) return `https://${host}${https[2] ? `:${https[2]}` : ''}`;
  }
  const http = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d+)\/?$/i.exec(input);
  if (http && validPort(http[5]!)) {
    const octets = http.slice(1, 5);
    const parts = octets.map(Number);
    const validIp = octets.every((part, index) => (part === '0' || !part.startsWith('0')) && parts[index]! <= 255);
    const [first, second] = parts;
    const local = first === 10 || (first === 172 && second! >= 16 && second! <= 31) ||
      (first === 192 && second === 168) || (first === 127 && second === 0 && parts[2] === 0 && parts[3] === 1);
    if (validIp && local) return `http://${octets.join('.')}:${http[5]}`;
  }
  throw new Error('EXPO_PUBLIC_API_URL debe ser HTTPS con dominio válido o HTTP con IP privada y puerto, sin rutas ni credenciales.');
};

const apiBaseUrl = (): string => normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL);

export const apiTimeoutMs = (url: string, configured: string | undefined): number => {
  if (configured !== undefined && configured !== '') {
    if (!/^\d+$/.test(configured)) throw new Error('EXPO_PUBLIC_API_TIMEOUT_MS debe ser un entero entre 1000 y 180000.');
    const value = Number(configured);
    if (!Number.isSafeInteger(value) || value < 1000 || value > 180000) throw new Error('EXPO_PUBLIC_API_TIMEOUT_MS debe ser un entero entre 1000 y 180000.');
    return value;
  }
  return url.startsWith('https://') ? 75000 : 5000;
};

export const apiFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
  const timeoutMs = apiTimeoutMs(url, process.env.EXPO_PUBLIC_API_TIMEOUT_MS);
  const controller = new AbortController();
  let timedOut = false;
  const forwardAbort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  else init.signal?.addEventListener('abort', forwardAbort, { once: true });
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new Error('La API tardó demasiado en responder. Revisa la conexión y vuelve a intentar.');
    if (init.signal?.aborted) throw error;
    throw new Error('No se pudo conectar con la API. Revisa la red y vuelve a intentar.');
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', forwardAbort);
  }
};

const readJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    throw new Error('La API devolvió una respuesta no válida.');
  }
};

export const login = async (
  employeeId: string,
  password: string,
): Promise<FalconSession> => {
  const response = await apiFetch(`${apiBaseUrl()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employeeId: employeeId.trim().toUpperCase(),
      password,
    }),
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? 'ID de empleado o contraseña incorrectos.'
        : 'No fue posible iniciar sesión.',
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('token' in body) ||
    typeof body.token !== 'string' ||
    !('expiresIn' in body) ||
    typeof body.expiresIn !== 'number' ||
    !('user' in body) ||
    typeof body.user !== 'object' ||
    body.user === null
  ) {
    throw new Error('La respuesta de autenticación no es válida.');
  }
  return {
    token: body.token,
    expiresIn: body.expiresIn,
    user: body.user as FalconUser,
  };
};

export const getMe = async (token: string): Promise<FalconUser> => {
  const response = await apiFetch(`${apiBaseUrl()}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await readJson(response);
  if (
    !response.ok ||
    typeof body !== 'object' ||
    body === null ||
    !('user' in body)
  ) {
    throw new Error('La sesión no está activa.');
  }
  return body.user as FalconUser;
};

export const logout = async (token: string): Promise<void> => {
  const response = await apiFetch(`${apiBaseUrl()}/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error('No se pudo cerrar la sesión en el servidor.');
  }
};

export const pushSyncOperations = async (
  token: string,
  deviceId: string,
  operations: OutboxOperation[],
): Promise<OperationResult[]> => {
  const response = await apiFetch(`${apiBaseUrl()}/sync/operations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      deviceId,
      operations: operations.map(({ deviceId: _deviceId, ...operation }) => operation),
    }),
  });
  const body = await readJson(response);
  if (
    !response.ok ||
    typeof body !== 'object' ||
    body === null ||
    !('results' in body) ||
    !Array.isArray(body.results)
  ) {
    throw new Error('La API no aceptó el outbox local.');
  }
  return body.results as OperationResult[];
};

export const pullSyncChanges = async (
  token: string,
  sinceVersion: number,
): Promise<SyncSnapshot> => {
  const response = await apiFetch(
    `${apiBaseUrl()}/sync/changes?sinceVersion=${sinceVersion}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const body = await readJson(response);
  if (
    !response.ok ||
    typeof body !== 'object' ||
    body === null ||
    !('serverVersion' in body) ||
    typeof body.serverVersion !== 'number' ||
    !('profile' in body) ||
    !('directory' in body) ||
    !Array.isArray(body.directory) ||
    !('news' in body) ||
    !Array.isArray(body.news) ||
    ('removedNewsIds' in body && (!Array.isArray(body.removedNewsIds) ||
      !body.removedNewsIds.every((id: unknown) => typeof id === 'string')))
  ) {
    throw new Error('La API devolvió una sincronización inválida.');
  }
  const removedNewsIds =
    'removedNewsIds' in body && Array.isArray(body.removedNewsIds)
      ? (body.removedNewsIds as string[])
      : [];
  return {
    ...(body as SyncSnapshot),
    directory: projectDirectory(body.directory),
    removedNewsIds,
  };
};

/** Listado autenticado de la API unificada. No utiliza datos ficticios. */
export const listDirectory = async (token: string): Promise<DirectoryApiEntry[]> => {
  const response = await apiFetch(`${apiBaseUrl()}/directory`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await readJson(response);
  if (!response.ok || typeof body !== 'object' || body === null ||
      !('items' in body) || !Array.isArray(body.items) ||
      !body.items.every((item: unknown) =>
        typeof item === 'object' && item !== null &&
        'id' in item && typeof item.id === 'number' &&
        'name' in item && typeof item.name === 'string')) {
    throw new Error('No se pudo cargar el Directorio desde la API.');
  }
  return projectDirectory(body.items);
};

const isNewsApiItem = (item: unknown): item is NewsApiItem =>
  typeof item === 'object' &&
  item !== null &&
  'id' in item &&
  typeof item.id === 'string' &&
  'title' in item &&
  typeof item.title === 'string' &&
  'body' in item &&
  typeof item.body === 'string' &&
  'version' in item &&
  typeof item.version === 'number' &&
  'updatedAt' in item &&
  typeof item.updatedAt === 'string';

const readErrorMessage = (body: unknown, fallback: string): string =>
  typeof body === 'object' &&
  body !== null &&
  'message' in body &&
  typeof body.message === 'string' &&
  body.message.trim().length > 0
    ? body.message
    : fallback;

export const listNews = async (
  token: string,
  search?: string,
): Promise<NewsItem[]> => {
  let query = '';
  if (search !== undefined) {
    const normalized = normalizeNewsSearch(search);
    if (!normalized.ok) {
      throw new Error(normalized.error);
    }
    if (normalized.value) {
      query = `?search=${encodeURIComponent(normalized.value)}`;
    }
  }

  const response = await apiFetch(`${apiBaseUrl()}/news${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(
      readErrorMessage(body, 'No se pudieron cargar las noticias desde la API.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('items' in body) ||
    !Array.isArray(body.items) ||
    !body.items.every(isNewsApiItem)
  ) {
    throw new Error('La API devolvió un listado de noticias inválido.');
  }
  return body.items.map(adaptNewsItem);
};

export const createNewsOnline = async (token: string, payload: NewsFormInput): Promise<NewsItem> => {
  const validated = validateNewsForm(payload.title, payload.body);
  if (!validated.ok) throw new Error(validated.error);
  const response = await apiFetch(`${apiBaseUrl()}/news`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(validated.value),
  });
  const body = await readJson(response);
  if (!response.ok) throw new Error(readErrorMessage(body, 'No se pudo publicar la noticia.'));
  if (typeof body !== 'object' || body === null || !('news' in body) || !isNewsApiItem(body.news)) throw new Error('La API devolvió una noticia inválida.');
  return adaptNewsItem(body.news);
};

export const updateNews = async (
  token: string,
  id: string,
  payload: NewsFormInput,
): Promise<NewsItem> => {
  const validated = validateNewsForm(payload.title, payload.body);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const response = await apiFetch(
    `${apiBaseUrl()}/news/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(validated.value),
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error('No tienes permisos para editar noticias.');
    }
    if (response.status === 404) {
      throw new Error('La noticia ya no existe en el servidor.');
    }
    throw new Error(
      readErrorMessage(body, 'No se pudo actualizar la noticia.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('news' in body) ||
    !isNewsApiItem(body.news)
  ) {
    throw new Error('La API devolvió una noticia actualizada inválida.');
  }
  return adaptNewsItem(body.news);
};

export const deactivateNews = async (
  token: string,
  id: string,
): Promise<NewsItem> => {
  const response = await apiFetch(
    `${apiBaseUrl()}/news/${encodeURIComponent(id)}/deactivate`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error('No tienes permisos para retirar noticias.');
    }
    if (response.status === 404) {
      throw new Error('La noticia ya no existe o ya fue retirada.');
    }
    throw new Error(
      readErrorMessage(body, 'No se pudo retirar la noticia.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('news' in body) ||
    !isNewsApiItem(body.news)
  ) {
    throw new Error('La API devolvió una respuesta inválida al retirar la noticia.');
  }
  return adaptNewsItem(body.news);
};

const VALID_COMPLAINT_TYPES: ReadonlySet<ComplaintType> = new Set([
  'QUEJA',
  'SUGERENCIA',
  'INCIDENCIA',
]);

const VALID_COMPLAINT_SEVERITIES: ReadonlySet<ComplaintSeverity> = new Set([
  'BAJA',
  'MEDIA',
  'ALTA',
  'CRITICA',
]);

const VALID_COMPLAINT_STATUSES: ReadonlySet<ComplaintStatusCode> = new Set([
  'RECEIVED',
  'UNDER_REVIEW',
  'RESOLVED',
  'CLOSED',
]);

const isComplaintCategory = (item: unknown): item is ComplaintCategory =>
  typeof item === 'object' &&
  item !== null &&
  'code' in item &&
  typeof item.code === 'string' &&
  'name' in item &&
  typeof item.name === 'string';

const isComplaintType = (value: unknown): value is ComplaintType =>
  typeof value === 'string' &&
  VALID_COMPLAINT_TYPES.has(value as ComplaintType);

const isComplaintSeverity = (value: unknown): value is ComplaintSeverity =>
  typeof value === 'string' &&
  VALID_COMPLAINT_SEVERITIES.has(value as ComplaintSeverity);

const isComplaintStatusCode = (value: unknown): value is ComplaintStatusCode =>
  typeof value === 'string' &&
  VALID_COMPLAINT_STATUSES.has(value as ComplaintStatusCode);

const isComplaintRecord = (item: unknown): item is ComplaintRecord =>
  typeof item === 'object' &&
  item !== null &&
  'id' in item &&
  typeof item.id === 'string' &&
  'folio' in item &&
  typeof item.folio === 'string' &&
  'type' in item &&
  (item.type === null || isComplaintType(item.type)) &&
  'category' in item &&
  isComplaintCategory(item.category) &&
  'reportedSeverity' in item &&
  (item.reportedSeverity === null || isComplaintSeverity(item.reportedSeverity)) &&
  'severity' in item &&
  (item.severity === null || isComplaintSeverity(item.severity)) &&
  'status' in item &&
  isComplaintCategory(item.status) &&
  'subject' in item &&
  typeof item.subject === 'string' &&
  'description' in item &&
  typeof item.description === 'string' &&
  'createdAt' in item &&
  typeof item.createdAt === 'string' &&
  'updatedAt' in item &&
  typeof item.updatedAt === 'string' &&
  'submitter' in item &&
  (item.submitter === null || (typeof item.submitter === 'object' &&
  'userId' in item.submitter &&
  typeof item.submitter.userId === 'number' &&
  'employeeNumber' in item.submitter &&
  typeof item.submitter.employeeNumber === 'string' &&
  'name' in item.submitter &&
  typeof item.submitter.name === 'string'));

export const fetchComplaintCategories = async (
  token: string,
): Promise<ComplaintCategory[]> => {
  const response = await apiFetch(`${apiBaseUrl()}/complaint-categories`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(
      readErrorMessage(
        body,
        'No se pudieron cargar las categorías de Falcón te escucha.',
      ),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('items' in body) ||
    !Array.isArray(body.items) ||
    !body.items.every(isComplaintCategory)
  ) {
    throw new Error('La API devolvió un catálogo de categorías inválido.');
  }
  return body.items;
};

export const createComplaint = async (
  token: string,
  payload: CreateComplaintPayload,
): Promise<CreatedComplaintSummary> => {
  const validated = validateComplaintForm(payload);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const response = await apiFetch(`${apiBaseUrl()}/complaints`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(validated.value),
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(
      readErrorMessage(body, 'No se pudo registrar el reporte.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('complaint' in body) ||
    typeof body.complaint !== 'object' ||
    body.complaint === null ||
    !('id' in body.complaint) ||
    typeof body.complaint.id !== 'string' ||
    !('folio' in body.complaint) ||
    typeof body.complaint.folio !== 'string' ||
    !('type' in body.complaint) ||
    !isComplaintType(body.complaint.type) ||
    !('reportedSeverity' in body.complaint) ||
    !isComplaintSeverity(body.complaint.reportedSeverity) ||
    !('severity' in body.complaint) ||
    !isComplaintSeverity(body.complaint.severity) ||
    !('status' in body.complaint) ||
    !isComplaintStatusCode(body.complaint.status) ||
    !('createdAt' in body.complaint) ||
    typeof body.complaint.createdAt !== 'string'
  ) {
    throw new Error('La API devolvió una confirmación de reporte inválida.');
  }
  return body.complaint as CreatedComplaintSummary;
};

export const fetchMyComplaints = async (
  token: string,
  page = 1,
  pageSize = 25,
): Promise<PaginatedComplaintsResponse> => {
  const response = await apiFetch(
    `${apiBaseUrl()}/complaints/mine?page=${page}&pageSize=${pageSize}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(
      readErrorMessage(body, 'No se pudieron cargar tus casos.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('items' in body) ||
    !Array.isArray(body.items) ||
    !body.items.every(isComplaintRecord) ||
    !('total' in body) ||
    typeof body.total !== 'number'
  ) {
    throw new Error('La API devolvió un listado de casos inválido.');
  }
  return {
    items: body.items,
    total: body.total,
    page: 'page' in body && typeof body.page === 'number' ? body.page : page,
    pageSize:
      'pageSize' in body && typeof body.pageSize === 'number'
        ? body.pageSize
        : pageSize,
  };
};

export const trackComplaintByFolio = async (
  token: string,
  folio: string,
): Promise<ComplaintTrackingResult> => {
  const normalized = normalizeFolioInput(folio);
  if (!normalized.ok) {
    throw new Error(normalized.error);
  }

  const response = await apiFetch(
    `${apiBaseUrl()}/complaints/track/${encodeURIComponent(normalized.value)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        'No se encontró el folio o pertenece a otra cuenta.',
      );
    }
    throw new Error(
      readErrorMessage(body, 'No se pudo consultar el folio.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('complaint' in body) ||
    typeof body.complaint !== 'object' ||
    body.complaint === null ||
    !('folio' in body.complaint) ||
    typeof body.complaint.folio !== 'string' ||
    !('type' in body.complaint) ||
    !(body.complaint.type === null || isComplaintType(body.complaint.type)) ||
    !('reportedSeverity' in body.complaint) ||
    !(body.complaint.reportedSeverity === null || isComplaintSeverity(body.complaint.reportedSeverity)) ||
    !('severity' in body.complaint) ||
    !(body.complaint.severity === null || isComplaintSeverity(body.complaint.severity)) ||
    !('status' in body.complaint) ||
    !isComplaintStatusCode(body.complaint.status) ||
    !('statusName' in body.complaint) ||
    typeof body.complaint.statusName !== 'string' ||
    !('updatedAt' in body.complaint) ||
    typeof body.complaint.updatedAt !== 'string'
  ) {
    throw new Error('La API devolvió un seguimiento de folio inválido.');
  }
  return body.complaint as ComplaintTrackingResult;
};

export const fetchAdminComplaints = async (
  token: string,
  filters: AdminComplaintFilters = {},
  page = 1,
  pageSize = 25,
): Promise<AdminComplaintsResponse> => {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  if (filters.status) params.set('status', filters.status);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.type) params.set('type', filters.type);
  if (filters.category) params.set('category', filters.category);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);

  const response = await apiFetch(
    `${apiBaseUrl()}/admin/complaints?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error(
        'Solo el rol Administrador puede acceder a la Bandeja general.',
      );
    }
    throw new Error(
      readErrorMessage(
        body,
        'No se pudo cargar la bandeja administrativa de casos.',
      ),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('items' in body) ||
    !Array.isArray(body.items) ||
    !body.items.every(isComplaintRecord) ||
    !('total' in body) ||
    typeof body.total !== 'number' ||
    !('summary' in body) ||
    typeof body.summary !== 'object' ||
    body.summary === null
  ) {
    throw new Error('La API devolvió una bandeja administrativa inválida.');
  }
  return {
    items: body.items,
    total: body.total,
    page: 'page' in body && typeof body.page === 'number' ? body.page : page,
    pageSize:
      'pageSize' in body && typeof body.pageSize === 'number'
        ? body.pageSize
        : pageSize,
    summary: body.summary as ComplaintsSummary,
  };
};

export const fetchAdminComplaintById = async (
  token: string,
  id: string,
): Promise<ComplaintRecord> => {
  const response = await apiFetch(
    `${apiBaseUrl()}/admin/complaints/${encodeURIComponent(id)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error(
        'Solo el rol Administrador puede consultar el detalle del caso.',
      );
    }
    if (response.status === 404) {
      throw new Error('El caso solicitado no existe.');
    }
    throw new Error(
      readErrorMessage(body, 'No se pudo cargar el detalle del caso.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('complaint' in body) ||
    !isComplaintRecord(body.complaint)
  ) {
    throw new Error('La API devolvió un detalle de caso inválido.');
  }
  return body.complaint;
};

export const updateAdminComplaint = async (
  token: string,
  id: string,
  payload: UpdateAdminComplaintPayload,
): Promise<ComplaintRecord> => {
  const response = await apiFetch(
    `${apiBaseUrl()}/admin/complaints/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  );
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error('Solo el rol Administrador puede evaluar o actualizar casos.');
    }
    if (response.status === 404) {
      throw new Error('El caso que intentas actualizar no existe.');
    }
    throw new Error(
      readErrorMessage(body, 'No se pudo actualizar la evaluación del caso.'),
    );
  }
  if (
    typeof body !== 'object' ||
    body === null ||
    !('complaint' in body) ||
    !isComplaintRecord(body.complaint)
  ) {
    throw new Error('La API devolvió un caso actualizado inválido.');
  }
  return body.complaint;
};

export const getComplaintPdfUrl = (payload: ComplaintPdfRequest): string => {
  const baseUrl = apiBaseUrl();
  if (payload.scope === 'single') {
    return `${baseUrl}/admin/complaints/${encodeURIComponent(payload.complaintId)}/report.pdf`;
  }
  const params = new URLSearchParams();
  const filters = payload.filters ?? {};
  for (const key of ['status', 'severity', 'type', 'category', 'from', 'to'] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return `${baseUrl}/admin/complaints/report.pdf${query ? `?${query}` : ''}`;
};

export interface AuditEvent {
  id: string;
  event: string;
  actorEmployeeNumber: string | null;
  entity: string;
  createdAt: string;
}

export interface AuditEventsPage {
  items: AuditEvent[];
  total: number;
  page: number;
  pageSize: number;
}

export const fetchAuditEvents = async (
  token: string,
  page = 1,
  pageSize = 10,
): Promise<AuditEventsPage> => {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    throw new Error('Paginación de auditoría inválida.');
  }

  const response = await apiFetch(
    `${apiBaseUrl()}/admin/audit?page=${page}&pageSize=${pageSize}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('La sesión ha expirado.');
    }
    if (response.status === 403) {
      throw new Error('No tienes permisos para consultar la auditoría.');
    }
    throw new Error('No fue posible consultar la auditoría.');
  }

  const body: unknown = await readJson(response);

  if (typeof body !== 'object' || body === null) {
    throw new Error('Respuesta de auditoría inválida.');
  }

  const data = body as Record<string, unknown>;

  if (
    data.status !== 'ok' ||
    !Array.isArray(data.items) ||
    !Number.isSafeInteger(data.total) ||
    (data.total as number) < 0 ||
    data.page !== page ||
    data.pageSize !== pageSize
  ) {
    throw new Error('Respuesta de auditoría inválida.');
  }

  const items: AuditEvent[] = data.items.map((raw: unknown) => {
    if (typeof raw !== 'object' || raw === null) {
      throw new Error('Evento de auditoría inválido.');
    }

    const item = raw as Record<string, unknown>;

    if (
      typeof item.id !== 'string' ||
      typeof item.event !== 'string' ||
      typeof item.entity !== 'string' ||
      typeof item.createdAt !== 'string' ||
      (
        item.actorEmployeeNumber !== null &&
        typeof item.actorEmployeeNumber !== 'string'
      )
    ) {
      throw new Error('Evento de auditoría inválido.');
    }

    return {
      id: item.id,
      event: item.event,
      entity: item.entity,
      createdAt: item.createdAt,
      actorEmployeeNumber: item.actorEmployeeNumber as string | null,
    };
  });

  return {
    items,
    total: data.total as number,
    page,
    pageSize,
  };
};

export interface AdminComplaintCategory {
  id: number;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

const readAdminComplaintCategory = (raw: unknown): AdminComplaintCategory => {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Categoría administrativa inválida.');
  }
  const item = raw as Record<string, unknown>;
  if (
    !Number.isSafeInteger(item.id) ||
    typeof item.code !== 'string' ||
    typeof item.name !== 'string' ||
    typeof item.active !== 'boolean' ||
    typeof item.createdAt !== 'string' ||
    typeof item.updatedAt !== 'string'
  ) {
    throw new Error('Categoría administrativa inválida.');
  }
  return {
    id: item.id as number,
    code: item.code,
    name: item.name,
    active: item.active,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
};

const readCatalogErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  if (response.status === 401) return 'La sesión ha expirado.';
  if (response.status === 403) return 'Solo el Administrador Técnico (TI) puede modificar el catálogo.';
  try {
    const body = await response.json();
    if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
      return body.message;
    }
  } catch {
    // Fallback
  }
  return fallback;
};

export const fetchAdminComplaintCategories = async (
  token: string,
): Promise<AdminComplaintCategory[]> => {
  const response = await apiFetch(`${apiBaseUrl()}/admin/complaint-categories`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(await readCatalogErrorMessage(response, 'No fue posible consultar el catálogo.'));
  }
  const body = await readJson(response);
  if (typeof body !== 'object' || body === null || !('items' in body) || !Array.isArray(body.items)) {
    throw new Error('Respuesta de catálogo inválida.');
  }
  return body.items.map(readAdminComplaintCategory);
};

export const createAdminComplaintCategory = async (
  token: string,
  input: { code: string; name: string },
): Promise<AdminComplaintCategory> => {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!/^[A-Z][A-Z0-9_]{1,39}$/.test(code)) {
    throw new Error('El código debe usar solo MAYÚSCULAS y guion bajo (ej. SEGURIDAD_HIGIENE).');
  }
  if (!name || name.length > 120) {
    throw new Error('El nombre de la categoría es obligatorio (máximo 120 caracteres).');
  }
  const response = await apiFetch(`${apiBaseUrl()}/admin/complaint-categories`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code, name }),
  });
  if (!response.ok) {
    throw new Error(await readCatalogErrorMessage(response, 'No se pudo crear la categoría.'));
  }
  const body = await readJson(response);
  if (typeof body !== 'object' || body === null || !('category' in body)) {
    throw new Error('Respuesta al crear categoría inválida.');
  }
  return readAdminComplaintCategory(body.category);
};

export const updateAdminComplaintCategory = async (
  token: string,
  id: number,
  input: { name?: string; active?: boolean },
): Promise<AdminComplaintCategory> => {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new Error('Identificador de categoría inválido.');
  }
  const payload: { name?: string; active?: boolean } = {};
  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed || trimmed.length > 120) {
      throw new Error('El nombre de la categoría debe tener entre 1 y 120 caracteres.');
    }
    payload.name = trimmed;
  }
  if (input.active !== undefined) {
    payload.active = input.active;
  }
  if (payload.name === undefined && payload.active === undefined) {
    throw new Error('Debes indicar nombre o estado activo.');
  }
  const response = await apiFetch(`${apiBaseUrl()}/admin/complaint-categories/${id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await readCatalogErrorMessage(response, 'No se pudo actualizar la categoría.'));
  }
  const body = await readJson(response);
  if (typeof body !== 'object' || body === null || !('category' in body)) {
    throw new Error('Respuesta al actualizar categoría inválida.');
  }
  return readAdminComplaintCategory(body.category);
};

export type {
  AdminCollaborator,
  AdminCollaboratorsPage,
} from '../features/administration/model';



const readAdminError = (status: number): Error => {
  switch (status) {
    case 400:
      return new Error('Los datos enviados no son válidos.');
    case 401:
      return new Error('La sesión ha expirado.');
    case 403:
      return new Error('No tienes permisos de Administración.');
    case 404:
      return new Error('Colaborador no encontrado.');
    case 409:
      return new Error(
        'La operación no puede completarse por un conflicto o una restricción de seguridad.',
      );
    default:
      return new Error('No fue posible completar la operación administrativa.');
  }
};

const isAdminCollaborator = (
  value: unknown,
): value is AdminCollaborator => {
  if (typeof value !== 'object' || value === null) return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === 'number' &&
    isValidCollaboratorId(item.id) &&
    typeof item.employeeNumber === 'string' &&
    typeof item.name === 'string' &&
    (item.email === null || typeof item.email === 'string') &&
    (item.position === null || typeof item.position === 'string') &&
    (item.area === null || typeof item.area === 'string') &&
    typeof item.active === 'boolean' &&
    typeof item.userActive === 'boolean' &&
    typeof item.role === 'string' &&
    typeof item.updatedAt === 'string'
  );
};

const readAdminCollaborator = (
  body: unknown,
): AdminCollaborator => {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Respuesta de Administración inválida.');
  }

  const data = body as Record<string, unknown>;

  if (
    data.status !== 'ok' ||
    !isAdminCollaborator(data.collaborator)
  ) {
    throw new Error('Respuesta de Administración inválida.');
  }

  return data.collaborator;
};

export const fetchAdminCollaborators = async (
  token: string,
  page = 1,
  pageSize = 10,
): Promise<AdminCollaboratorsPage> => {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    throw new Error('Paginación de colaboradores inválida.');
  }

  const response = await apiFetch(
    `${apiBaseUrl()}/admin/collaborators?page=${page}&pageSize=${pageSize}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );

  if (!response.ok) throw readAdminError(response.status);

  const body: unknown = await readJson(response);

  if (typeof body !== 'object' || body === null) {
    throw new Error('Respuesta de Administración inválida.');
  }

  const data = body as Record<string, unknown>;

  if (
    data.status !== 'ok' ||
    !Array.isArray(data.items) ||
    !data.items.every(isAdminCollaborator) ||
    !Number.isSafeInteger(data.total) ||
    (data.total as number) < 0 ||
    data.page !== page ||
    data.pageSize !== pageSize
  ) {
    throw new Error('Respuesta de Administración inválida.');
  }

  return {
    items: data.items,
    total: data.total as number,
    page,
    pageSize,
  };
};

export const createAdminCollaborator = async (
  token: string,
  form: CreateCollaboratorForm,
): Promise<AdminCollaborator> => {
  const payload = validateCreateCollaboratorForm(form);

  const response = await apiFetch(
    `${apiBaseUrl()}/admin/collaborators`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) throw readAdminError(response.status);

  return readAdminCollaborator(await readJson(response));
};

export const updateAdminCollaborator = async (
  token: string,
  id: number,
  form: CollaboratorForm,
): Promise<AdminCollaborator> => {
  if (!isValidCollaboratorId(id)) {
    throw new Error('Identificador de colaborador inválido.');
  }

  const payload = validateCollaboratorForm(form);

  const response = await apiFetch(
    `${apiBaseUrl()}/admin/collaborators/${id}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) throw readAdminError(response.status);

  return readAdminCollaborator(await readJson(response));
};

const changeAdminCollaboratorStatus = async (
  token: string,
  id: number,
  action: 'deactivate' | 'reactivate',
): Promise<AdminCollaborator> => {
  if (!isValidCollaboratorId(id)) {
    throw new Error('Identificador de colaborador inválido.');
  }

  const response = await apiFetch(
    `${apiBaseUrl()}/admin/collaborators/${id}/${action}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    },
  );

  if (!response.ok) throw readAdminError(response.status);

  return readAdminCollaborator(await readJson(response));
};

export const deactivateAdminCollaborator = (
  token: string,
  id: number,
): Promise<AdminCollaborator> =>
  changeAdminCollaboratorStatus(token, id, 'deactivate');

export const reactivateAdminCollaborator = (
  token: string,
  id: number,
): Promise<AdminCollaborator> =>
  changeAdminCollaboratorStatus(token, id, 'reactivate');
