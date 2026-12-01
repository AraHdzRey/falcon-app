import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app';
import { createTokenService } from '../src/services/token.service';
import type {
  AuthRepository,
  HealthRepository,
  LoginResult,
  SessionUser,
} from '../src/types/auth';
import type {
  OperationResult,
  SyncOperation,
  SyncRepository,
  SyncSnapshot,
} from '../src/types/sync';
import type {
  AuditView,
  CollaboratorInput,
  CollaboratorUpdate,
  CollaboratorView,
  ComplaintFilters,
  ComplaintReportExportDetails,
  ComplaintStatusUpdate,
  ComplaintView,
  CreateComplaintInput,
  ModulesRepository,
  NewsFilters,
  NewsView,
} from '../src/types/modules';

const collaborator: SessionUser = {
  userId: 10,
  collaboratorId: 20,
  employeeNumber: 'FALCON001',
  name: 'Usuario de prueba',
  role: 'colaborador',
  tokenVersion: 0,
};

class FakeRepository implements AuthRepository, HealthRepository, SyncRepository {
  loginResult: LoginResult | null = { user: collaborator };
  sessionUser: SessionUser | null = collaborator;
  revokedUserId: number | null = null;
  appliedOperations: SyncOperation[] = [];
  serverVersion = 4;
  newsProvider: () => NewsView[] = () => [];
  directoryFixture = [{ id: 20, name: 'Usuario de prueba', email: 'a@example.test', position: 'Analista', area: 'TI', employeeId: 'SECRET_EMPLOYEE', role: 'administrador', userActive: true }];

  async verifyCredentials(): Promise<LoginResult | null> {
    return this.loginResult;
  }

  async getSessionUser(userId: number, tokenVersion: number): Promise<SessionUser | null> {
    return this.sessionUser?.userId === userId && this.sessionUser.tokenVersion === tokenVersion
      ? this.sessionUser : null;
  }

  async revokeSessions(userId: number): Promise<void> {
    this.revokedUserId = userId;
  }

  async check(): Promise<{ database: string }> {
    return { database: 'falcon_db_test' };
  }

  async getChanges(user: SessionUser, sinceVersion: number): Promise<SyncSnapshot> {
    const items = this.newsProvider();
    return {
      serverVersion: this.serverVersion,
      profile: {
        id: user.userId,
        collaboratorId: user.collaboratorId,
        employeeNumber: user.employeeNumber,
        name: user.name,
        role: user.role,
      },
      directory: this.directoryFixture,
      news: items
        .filter((item) => item.active && item.version > sinceVersion)
        .map((item) => ({
          id: item.id,
          title: item.title,
          body: item.body,
          version: item.version,
          updatedAt: item.updatedAt,
        })),
      removedNewsIds: items
        .filter((item) => !item.active && item.version > sinceVersion)
        .map((item) => item.id),
    };
  }

  async applyOperations(
    _user: SessionUser,
    operations: SyncOperation[],
  ): Promise<OperationResult[]> {
    this.appliedOperations = operations;
    return operations.map((operation) => ({
      id: operation.id,
      status: 'applied' as const,
      version: 5,
    }));
  }
}

const collaboratorView: CollaboratorView = {
  id: 20,
  employeeNumber: 'FALCON001',
  name: 'Usuario de prueba',
  email: 'falcon001@example.test',
  position: 'Analista',
  area: 'TI',
  active: true,
  userActive: true,
  role: 'colaborador',
  updatedAt: '2026-11-16T12:00:00.000Z',
};

const complaintView: ComplaintView = {
  id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  folio: 'FLC-ABCD-1234',
  type: 'QUEJA',
  category: { code: 'PROCESOS', name: 'Procesos' },
  reportedSeverity: 'ALTA',
  severity: 'ALTA',
  status: { code: 'RECEIVED', name: 'Recibida' },
  anonymous: false,
  subject: 'Caso sintético',
  description: 'Descripción sintética',
  followUpNote: null,
  createdAt: '2026-11-16T12:00:00.000Z',
  updatedAt: '2026-11-16T12:00:00.000Z',
  resolvedAt: null,
  submitter: {
    userId: 10,
    employeeNumber: 'FALCON001',
    name: 'Usuario de prueba',
    email: 'falcon001@example.test',
    area: 'TI',
    position: 'Analista',
  },
};

const otherUserComplaintView: ComplaintView = {
  id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddde',
  folio: 'FLC-WXYZ-5678',
  type: 'SUGERENCIA',
  category: { code: 'AMBIENTE_LABORAL', name: 'Ambiente laboral' },
  reportedSeverity: 'BAJA',
  severity: 'BAJA',
  status: { code: 'UNDER_REVIEW', name: 'En revisión' },
  anonymous: false,
  subject: 'Sugerencia de otro colaborador',
  description: 'Contenido de otro colaborador.',
  followUpNote: 'Revisando propuesta.',
  createdAt: '2026-11-17T12:00:00.000Z',
  updatedAt: '2026-11-17T12:00:00.000Z',
  resolvedAt: null,
  submitter: {
    userId: 99,
    employeeNumber: 'FALCON099',
    name: 'Otro colaborador',
    email: 'falcon099@example.test',
    area: 'Operaciones',
    position: 'Coordinador',
  },
};

class FakeModulesRepository implements ModulesRepository {
  async getAdminDashboard() {
    return { news: { published: 2, retired: 1 }, directory: { active: 4 },
      complaints: { total: 6, categories: [{ code: 'COMEDOR', name: 'Comedor', count: 6 }],
        byArea: [
          { area: 'Operaciones', total: 4, active: 2, highOrCritical: 2 },
          { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 1 },
        ],
        responseTime: { averageMinutes: null, sampleSize: 0 as const, definition: 'Sin datos' }, businessDeadline: { provisional: true as const, active: 6, overdue: 2, within: 4, nextDueAt: null, asOf: '2026-11-30T18:00:00.000Z' }, open: 1, inProgress: 2, resolved: 3, closed: 0,
        severity: { low: 1, medium: 2, high: 3, critical: 0, unclassified: 0 } } };
  }
  complaintActor: SessionUser | null | undefined;
  lastCreatedComplaintInput: CreateComplaintInput | null = null;
  lastComplaintFilters: ComplaintFilters | undefined;
  lastStatusUpdate: ComplaintStatusUpdate | null = null;
  exportedReports: Array<{
    actor: SessionUser;
    details: ComplaintReportExportDetails;
  }> = [];
  complaints: ComplaintView[] = [complaintView, otherUserComplaintView];
  deactivationStatus: 'ok' | 'self_action' | 'last_admin' = 'ok';
  auditEvents: AuditView[] = [
    {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      event: 'NEWS_PUBLISHED',
      actorEmployeeNumber: 'FALCON001',
      entity: 'news',
      entityId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      details: { version: 5 },
      createdAt: '2026-11-16T12:00:00.000Z',
    },
  ];
  newsItems: NewsView[] = [
    {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      title: 'Mantenimiento de sistemas',
      body: 'Ventana programada de soporte técnico durante el fin de semana.',
      active: true,
      version: 5,
      createdAt: '2026-11-16T12:00:00.000Z',
      updatedAt: '2026-11-16T12:00:00.000Z',
    },
    {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccd',
      title: 'Aviso administrativo',
      body: 'Nuevo horario de atención para la coordinación interna.',
      active: true,
      version: 4,
      createdAt: '2026-11-15T12:00:00.000Z',
      updatedAt: '2026-11-15T12:00:00.000Z',
    },
  ];

  async listDirectory(): Promise<CollaboratorView[]> {
    return [collaboratorView];
  }
  async getProfile() {
    return { ...collaboratorView, userId: 10 };
  }
  async listCollaborators() {
    return { items: [collaboratorView], total: 1 };
  }
  async createCollaborator(input: CollaboratorInput) {
    return {
      status: 'ok' as const,
      value: {
        ...collaboratorView,
        employeeNumber: input.employeeNumber,
        name: input.name,
        role: input.role,
      },
    };
  }
  async updateCollaborator(_id: number, input: CollaboratorUpdate) {
    return {
      status: 'ok' as const,
      value: { ...collaboratorView, ...input },
    };
  }
  async deactivateCollaborator() {
    if (this.deactivationStatus !== 'ok') {
      return { status: this.deactivationStatus } as const;
    }
    return {
      status: 'ok' as const,
      value: { ...collaboratorView, active: false, userActive: false },
    };
  }
  async reactivateCollaborator() {
    return { status: 'ok' as const, value: collaboratorView };
  }
  async listNews(filters?: NewsFilters) {
    const search = filters?.search?.toLowerCase();
    return this.newsItems.filter((item) => {
      if (!item.active) return false;
      if (!search) return true;
      return (
        item.title.toLowerCase().includes(search) ||
        item.body.toLowerCase().includes(search)
      );
    });
  }
  async getNews(id: string) {
    return this.newsItems.find((item) => item.id === id && item.active) ?? null;
  }
  async createNews(input: { title: string; body: string }) {
    const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const created: NewsView = {
      id,
      title: input.title,
      body: input.body,
      active: true,
      version: 5,
      createdAt: '2026-11-16T12:00:00.000Z',
      updatedAt: '2026-11-16T12:00:00.000Z',
    };
    const index = this.newsItems.findIndex((item) => item.id === id);
    if (index >= 0) {
      this.newsItems[index] = created;
    } else {
      this.newsItems.unshift(created);
    }
    return created;
  }
  async updateNews(id: string, input: { title: string; body: string }) {
    const index = this.newsItems.findIndex((item) => item.id === id);
    if (index < 0) return null;
    const current = this.newsItems[index]!;
    const updated: NewsView = {
      ...current,
      ...input,
      active: true,
      version: current.version + 1,
    };
    this.newsItems[index] = updated;
    return updated;
  }
  async deactivateNews(id: string, actor: SessionUser) {
    const index = this.newsItems.findIndex((item) => item.id === id && item.active);
    if (index < 0) return null;
    const current = this.newsItems[index]!;
    const maxVersion = Math.max(...this.newsItems.map((item) => item.version), 0);
    const updated: NewsView = {
      ...current,
      active: false,
      version: maxVersion + 1,
    };
    this.newsItems[index] = updated;
    this.auditEvents.unshift({
      id: `eeeeeeee-eeee-4eee-8eee-${String(this.auditEvents.length + 1).padStart(12, '0')}`,
      event: 'NEWS_DEACTIVATED',
      actorEmployeeNumber: actor.employeeNumber,
      entity: 'news',
      entityId: id,
      details: { version: updated.version },
      createdAt: '2026-11-25T14:00:00.000Z',
    });
    return updated;
  }
  async listComplaintCategories() {
    return [
      { code: 'AMBIENTE_LABORAL', name: 'Ambiente laboral' },
      { code: 'PROCESOS', name: 'Procesos' },
      { code: 'INFRAESTRUCTURA', name: 'Infraestructura' },
      { code: 'SEGURIDAD', name: 'Seguridad' },
      { code: 'OTRO', name: 'Otro' },
    ];
  }
  async listAllComplaintCategories() {
    return [
      {
        id: 1,
        code: 'COMEDOR',
        name: 'Comedor',
        active: true,
        createdAt: '2026-11-30T12:00:00.000Z',
        updatedAt: '2026-11-30T12:00:00.000Z',
      },
    ];
  }
  async createComplaintCategory(input: { code: string; name: string }) {
    return {
      status: 'ok' as const,
      value: {
        id: 2,
        code: input.code,
        name: input.name,
        active: true,
        createdAt: '2026-12-01T12:00:00.000Z',
        updatedAt: '2026-12-01T12:00:00.000Z',
      },
    };
  }
  async updateComplaintCategory(id: number, input: { name?: string; active?: boolean }) {
    return {
      status: 'ok' as const,
      value: {
        id,
        code: 'COMEDOR',
        name: input.name ?? 'Comedor',
        active: input.active ?? true,
        createdAt: '2026-11-30T12:00:00.000Z',
        updatedAt: '2026-12-01T12:00:00.000Z',
      },
    };
  }
  async createComplaint(input: CreateComplaintInput, actor: SessionUser) {
    this.complaintActor = actor;
    this.lastCreatedComplaintInput = input;
    return {
      status: 'ok' as const,
      value: {
        id: complaintView.id,
        folio: complaintView.folio,
        type: input.type,
        reportedSeverity: input.severity,
        severity: input.severity,
        status: 'RECEIVED' as const,
        createdAt: complaintView.createdAt,
      },
    };
  }
  async listMyComplaints(userId: number) {
    const items = this.complaints.filter(
      (item) => item.submitter?.userId === userId,
    );
    return { items, total: items.length };
  }
  async getComplaintByFolio(folio: string) {
    const found = this.complaints.find((item) => item.folio === folio);
    if (!found) return null;
    return {
      folio: found.folio,
      type: found.type,
      reportedSeverity: found.reportedSeverity,
      severity: found.severity,
      status: found.status.code,
      statusName: found.status.name,
      followUpNote: found.followUpNote,
      updatedAt: found.updatedAt,
      resolvedAt: found.resolvedAt,
      remitenteUsuarioId: found.submitter?.userId ?? null,
    };
  }
  async trackComplaint(folio: string) {
    return this.getComplaintByFolio(folio);
  }
  async listComplaints(
    _page: number,
    _pageSize: number,
    filters: ComplaintFilters = {},
  ) {
    this.lastComplaintFilters = filters;
    const filtered = this.complaints.filter((item) => {
      if (filters.status && item.status.code !== filters.status) return false;
      if (filters.severity && item.severity !== filters.severity) return false;
      if (filters.type && item.type !== filters.type) return false;
      if (filters.category && item.category.code !== filters.category) {
        return false;
      }
      return true;
    });
    const summary = {
      bySeverity: { BAJA: 0, MEDIA: 0, ALTA: 0, CRITICA: 0 },
      byStatus: { RECEIVED: 0, UNDER_REVIEW: 0, RESOLVED: 0, CLOSED: 0 },
    };
    for (const item of filtered) {
      if (item.severity !== null) summary.bySeverity[item.severity] += 1;
      summary.byStatus[
        item.status.code as keyof typeof summary.byStatus
      ] += 1;
    }
    return { items: filtered, total: filtered.length, summary };
  }
  async getComplaint(id: string) {
    return this.complaints.find((item) => item.id === id) ?? null;
  }
  async updateComplaintStatus(
    id: string,
    input: ComplaintStatusUpdate,
  ) {
    this.lastStatusUpdate = input;
    const current = this.complaints.find((item) => item.id === id);
    if (!current) return { status: 'not_found' as const };
    const nextStatusCode = input.statusCode ?? current.status.code;
    const updated: ComplaintView = {
      ...current,
      status: {
        code: nextStatusCode,
        name:
          nextStatusCode === 'UNDER_REVIEW'
            ? 'En revisión'
            : nextStatusCode === 'RESOLVED'
              ? 'Resuelta'
              : nextStatusCode === 'CLOSED'
                ? 'Cerrada'
                : 'Recibida',
      },
      severity: input.severity ?? current.severity,
      followUpNote:
        input.followUpNote !== undefined
          ? input.followUpNote
          : current.followUpNote,
      resolvedAt: ['RESOLVED', 'CLOSED'].includes(nextStatusCode)
        ? current.resolvedAt ?? '2026-11-18T12:00:00.000Z'
        : null,
    };
    return {
      status: 'ok' as const,
      value: updated,
    };
  }
  async recordComplaintReportExport(
    actor: SessionUser,
    details: ComplaintReportExportDetails,
  ) {
    this.exportedReports.push({ actor, details });
  }
  async listAudit() {
    return {
      items: [...this.auditEvents],
      total: this.auditEvents.length,
    };
  }
}

const setup = (trustRenderProxy = false) => {
  const repository = new FakeRepository();
  const modulesRepository = new FakeModulesRepository();
  repository.newsProvider = () => modulesRepository.newsItems;
  const tokens = createTokenService('t'.repeat(64));
  const app = createApp({
    authRepository: repository,
    healthRepository: repository,
    syncRepository: repository,
    modulesRepository,
    tokens,
    corsOrigins: ['http://localhost:8081'],
    trustRenderProxy,
  });
  return { app, repository, modulesRepository, tokens };
};

test('proxy Render: cabeceras falsificadas no evaden el límite de login', async () => {
  const { app } = setup(true);
  for (let i = 0; i < 5; i++) {
    const response = await request(app).post('/auth/login')
      .set('X-Forwarded-For', `198.51.100.${i + 1}, 203.0.113.7`)
      .send({ employeeId: '', password: '' });
    assert.equal(response.status, 400);
  }
  const blocked = await request(app).post('/auth/login')
    .set('X-Forwarded-For', '192.0.2.99, 203.0.113.7')
    .send({ employeeId: '', password: '' });
  assert.equal(blocked.status, 429);
  const other = await request(app).post('/auth/login')
    .set('X-Forwarded-For', '198.51.100.1, 203.0.113.8')
    .send({ employeeId: '', password: '' });
  assert.equal(other.status, 400);
});

test('CORS permite Bearer para PDF solo desde el origen web autorizado', async () => {
  const { app } = setup();
  const allowed = await request(app).options('/admin/complaints/report.pdf')
    .set('Origin', 'http://localhost:8081').set('Access-Control-Request-Method', 'GET')
    .set('Access-Control-Request-Headers', 'authorization');
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:8081');
  assert.match(String(allowed.headers['access-control-allow-headers']), /authorization/i);
  const forbidden = await request(app).options('/admin/complaints/report.pdf')
    .set('Origin', 'https://untrusted.example').set('Access-Control-Request-Method', 'GET');
  assert.equal(forbidden.headers['access-control-allow-origin'], undefined);
});

test('dashboard solo permite administrador vigente y devuelve únicamente indicadores', async () => {
  const { app, repository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  assert.equal((await request(app).get('/admin/dashboard')).status, 401);
  assert.equal((await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`)).status, 403);
  repository.sessionUser = { ...collaborator, role: 'editor_noticias' };
  assert.equal((await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`)).status, 403);
  repository.sessionUser = { ...collaborator, role: 'auditor' };
  assert.equal((await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`)).status, 403);
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const response = await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.body.summary.complaints.inProgress, 2);
  assert.equal(response.body.summary.complaints.total, 6);
  assert.deepEqual(response.body.summary.complaints.byArea, [
    { area: 'Operaciones', total: 4, active: 2, highOrCritical: 2 },
    { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 1 },
  ]);
  assert.equal(response.body.summary.complaints.businessDeadline.provisional, true);
  assert.equal(response.body.summary.news.retired, 1);
  assert.equal(JSON.stringify(response.body).includes('folio'), false);
  repository.sessionUser = null;
  assert.equal((await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`)).status, 401);
});

test('GET /health responde 200', async () => {
  const { app } = setup();
  const response = await request(app).get('/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
});

test('OpenAPI y Swagger exponen el contrato unificado', async () => {
  const { app } = setup();
  const contract = await request(app).get('/openapi.json');
  assert.equal(contract.status, 200);
  assert.equal(contract.body.info.version, '1.1.0');
  assert.ok(Object.keys(contract.body.paths).length >= 20);
  assert.ok(contract.body.paths['/directory']);
  assert.ok(contract.body.paths['/complaints/track/{folio}']);
  assert.equal((await request(app).get('/docs/')).status, 200);
});

test('POST /auth/login acepta credenciales válidas', async () => {
  const { app } = setup();
  const response = await request(app).post('/auth/login').send({
    employeeId: 'FALCON001',
    password: 'solo-para-pruebas',
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.user.role, 'colaborador');
  assert.equal(typeof response.body.token, 'string');
});

test('POST /auth/login rechaza credenciales incorrectas', async () => {
  const { app, repository } = setup();
  repository.loginResult = null;
  const response = await request(app).post('/auth/login').send({
    employeeId: 'FALCON001',
    password: 'incorrecta',
  });
  assert.equal(response.status, 401);
});

test('POST /auth/login conserva compatibilidad con el contrato heredado', async () => {
  const { app } = setup();
  const response = await request(app).post('/auth/login').send({
    numeroEmpleado: 'FALCON001',
    contrasena: 'solo-para-pruebas',
  });
  assert.equal(response.status, 200);
});

test('GET /auth/me rechaza un usuario inactivo', async () => {
  const { app, repository, tokens } = setup();
  repository.sessionUser = null;
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .get('/auth/me')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 401);
});

test('el endpoint protegido valida el rol', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .get('/admin/ping')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 403);
});

test('POST /auth/logout revoca la sesión en el servidor', async () => {
  const { app, repository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .post('/auth/logout')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.equal(repository.revokedUserId, 10);
});

test('GET /sync/changes exige autenticación', async () => {
  const { app } = setup();
  const response = await request(app).get('/sync/changes?sinceVersion=0');
  assert.equal(response.status, 401);
});

test('GET /sync/changes devuelve la versión central', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .get('/sync/changes?sinceVersion=0')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.equal(response.body.serverVersion, 4);
});

test('POST /sync/operations acepta una operación idempotente válida', async () => {
  const { app, repository, tokens } = setup();
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .post('/sync/operations')
    .set('Authorization', `Bearer ${token}`)
    .send({
      deviceId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      operations: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          entity: 'news',
          operation: 'upsert',
          baseVersion: null,
          payload: {
            id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            title: 'Noticia sintética',
            body: 'Contenido exclusivo para pruebas.',
          },
        },
      ],
    });
  assert.equal(response.status, 200);
  assert.equal(response.body.results[0].status, 'applied');
  assert.equal(repository.appliedOperations.length, 1);
});

test('POST /sync/operations rechaza un rol sin permiso editorial', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .post('/sync/operations')
    .set('Authorization', `Bearer ${token}`)
    .send({ deviceId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', operations: [] });
  assert.equal(response.status, 403);
});

test('GET /directory devuelve sólo el perfil público autenticado', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .get('/directory?search=Usuario&area=TI')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.body.items[0]).sort(), ['area', 'email', 'id', 'name', 'position']);
  assert.equal(response.body.items[0].name, 'Usuario de prueba');
  assert.doesNotMatch(JSON.stringify(response.body), /password|tokenVersion|curp|rfc/i);
});

test('GET /profile/me separa perfil funcional de identidad', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .get('/profile/me')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.equal(response.body.profile.area, 'TI');
});

test('administración de colaboradores exige rol administrador', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app)
    .post('/admin/collaborators')
    .set('Authorization', `Bearer ${token}`)
    .send({
      employeeNumber: 'FALCON002',
      name: 'Cuenta sintética',
      role: 'colaborador',
      temporaryPassword: 'temporal-sintetica-123',
    });
  assert.equal(response.status, 403);
});

test('administrador puede crear, editar, desactivar y reactivar colaborador', async () => {
  const { app, repository, tokens } = setup();
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };
  const created = await request(app)
    .post('/admin/collaborators')
    .set(authorization)
    .send({
      employeeNumber: 'FALCON002',
      name: 'Cuenta sintética',
      email: 'falcon002@example.test',
      position: 'Analista',
      area: 'TI',
      role: 'colaborador',
      temporaryPassword: 'temporal-sintetica-123',
    });
  assert.equal(created.status, 201);
  assert.equal('temporaryPassword' in created.body.collaborator, false);
  assert.equal((await request(app).put('/admin/collaborators/20')
    .set(authorization).send({
      name: 'Cuenta actualizada', email: 'falcon002@example.test',
      position: 'Especialista', area: 'TI', role: 'colaborador',
    })).status, 200);
  assert.equal((await request(app).patch('/admin/collaborators/20/deactivate')
    .set(authorization)).status, 200);
  assert.equal((await request(app).patch('/admin/collaborators/20/reactivate')
    .set(authorization)).status, 200);
});

test('administración bloquea auto-desactivación y último administrador', async () => {
  const { app, repository, modulesRepository, tokens } = setup();
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };
  modulesRepository.deactivationStatus = 'self_action';
  assert.equal((await request(app).patch('/admin/collaborators/20/deactivate')
    .set(authorization)).status, 409);
  modulesRepository.deactivationStatus = 'last_admin';
  assert.equal((await request(app).patch('/admin/collaborators/21/deactivate')
    .set(authorization)).status, 409);
});

test('noticias requieren autenticación y autorización editorial', async () => {
  const { app, repository, tokens } = setup();
  assert.equal((await request(app).get('/news')).status, 401);
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  assert.equal((await request(app).post('/news')
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Nueva', body: 'Contenido' })).status, 403);
  repository.sessionUser = { ...collaborator, role: 'editor_noticias' };
  const created = await request(app).post('/news')
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Nueva noticia sintética', body: 'Contenido sintético' });
  assert.equal(created.status, 201);
  const updated = await request(app)
    .patch(`/news/${created.body.news.id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Noticia actualizada', body: 'Contenido actualizado' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.news.version, 6);
});

test('GET /news lista y filtra por search en título y contenido sin distinguir mayúsculas', async () => {
  const { app, tokens } = setup();
  const authorization = {
    Authorization: `Bearer ${tokens.sign({ userId: 10, tokenVersion: 0 })}`,
  };

  const all = await request(app).get('/news').set(authorization);
  assert.equal(all.status, 200);
  assert.equal(all.body.status, 'ok');
  assert.equal(all.body.total, 2);
  assert.equal(all.body.items.length, 2);

  const byTitle = await request(app)
    .get('/news?search=MANTENIMIENTO')
    .set(authorization);
  assert.equal(byTitle.status, 200);
  assert.equal(byTitle.body.total, 1);
  assert.equal(byTitle.body.items[0].id, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

  const byBody = await request(app)
    .get('/news?search=COORDINACIÓN')
    .set(authorization);
  assert.equal(byBody.status, 200);
  assert.equal(byBody.body.total, 1);
  assert.equal(byBody.body.items[0].id, 'cccccccc-cccc-4ccc-8ccc-cccccccccccd');

  const empty = await request(app)
    .get('/news?search=sin-coincidencias')
    .set(authorization);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.items, []);
  assert.equal(empty.body.total, 0);
});

test('GET /news rechaza parámetros search inválidos con 400', async () => {
  const { app, tokens } = setup();
  const authorization = {
    Authorization: `Bearer ${tokens.sign({ userId: 10, tokenVersion: 0 })}`,
  };

  const invalidQueries = [
    '/news?search=',
    '/news?search=%20%20%20',
    `/news?search=${'a'.repeat(121)}`,
    '/news?search=a&search=b',
    '/news?search=hola%00mundo',
    '/news?search=hola%0amundo',
    '/news?search=hola%7fmundo',
  ];

  for (const queryPath of invalidQueries) {
    const response = await request(app).get(queryPath).set(authorization);
    assert.equal(response.status, 400, queryPath);
    assert.deepEqual(response.body, {
      status: 'error',
      message: 'Filtros inválidos',
    });
  }
});

test('GET /news/:id valida UUID y devuelve 404 cuando no existe', async () => {
  const { app, tokens } = setup();
  const authorization = {
    Authorization: `Bearer ${tokens.sign({ userId: 10, tokenVersion: 0 })}`,
  };

  const existing = await request(app)
    .get('/news/cccccccc-cccc-4ccc-8ccc-cccccccccccc')
    .set(authorization);
  assert.equal(existing.status, 200);
  assert.equal(existing.body.news.title, 'Mantenimiento de sistemas');

  const invalidId = await request(app).get('/news/no-es-uuid').set(authorization);
  assert.equal(invalidId.status, 400);
  assert.deepEqual(invalidId.body, { status: 'error', message: 'ID inválido' });

  const missing = await request(app)
    .get('/news/99999999-9999-4999-8999-999999999999')
    .set(authorization);
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, {
    status: 'error',
    message: 'Noticia no encontrada',
  });
});

test('POST /news y PATCH /news/:id validan body, caracteres de control y UUID', async () => {
  const { app, repository, tokens } = setup();
  repository.sessionUser = { ...collaborator, role: 'editor_noticias' };
  const authorization = {
    Authorization: `Bearer ${tokens.sign({ userId: 10, tokenVersion: 0 })}`,
  };
  const existingId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const missingId = '99999999-9999-4999-8999-999999999999';

  const invalidBodies: unknown[] = [
    ['arreglo'],
    { title: '   ', body: 'Contenido válido' },
    { title: 'Título válido', body: '   ' },
    { title: 'Título\u0000inválido', body: 'Contenido válido' },
    { title: 'Título\ncon salto', body: 'Contenido válido' },
    { title: 'Título válido', body: 'Contenido\u0000inválido' },
    { title: 'Título válido', body: 'Contenido\u000binválido' },
    { title: 'Título válido', body: 'Contenido\u007finválido' },
  ];

  for (const invalidBody of invalidBodies) {
    const postResponse = await request(app)
      .post('/news')
      .set(authorization)
      .send(invalidBody as object);
    assert.equal(postResponse.status, 400);
    assert.deepEqual(postResponse.body, {
      status: 'error',
      message: 'Noticia inválida',
    });

    const patchResponse = await request(app)
      .patch(`/news/${existingId}`)
      .set(authorization)
      .send(invalidBody as object);
    assert.equal(patchResponse.status, 400);
    assert.deepEqual(patchResponse.body, {
      status: 'error',
      message: 'Noticia inválida',
    });
  }

  const multiline = await request(app)
    .post('/news')
    .set(authorization)
    .send({ title: 'Aviso multilínea', body: 'Línea 1\n\tLínea 2\r\nLínea 3' });
  assert.equal(multiline.status, 201);

  const patchInvalidId = await request(app)
    .patch('/news/no-es-uuid')
    .set(authorization)
    .send({ title: 'Título', body: 'Contenido' });
  assert.equal(patchInvalidId.status, 400);
  assert.deepEqual(patchInvalidId.body, { status: 'error', message: 'ID inválido' });

  const patchMissing = await request(app)
    .patch(`/news/${missingId}`)
    .set(authorization)
    .send({ title: 'Título', body: 'Contenido' });
  assert.equal(patchMissing.status, 404);
  assert.deepEqual(patchMissing.body, {
    status: 'error',
    message: 'Noticia no encontrada',
  });
});

test('PATCH /news/:id/deactivate exige autenticación, rol editorial y valida UUID/existencia', async () => {
  const { app, repository, tokens } = setup();
  const existingId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const missingId = '99999999-9999-4999-8999-999999999999';
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  assert.equal((await request(app).patch(`/news/${existingId}/deactivate`)).status, 401);

  assert.equal(
    (await request(app).patch(`/news/${existingId}/deactivate`).set(authorization)).status,
    403,
  );

  repository.sessionUser = { ...collaborator, role: 'editor_noticias' };
  const invalidId = await request(app)
    .patch('/news/no-es-uuid/deactivate')
    .set(authorization);
  assert.equal(invalidId.status, 400);
  assert.deepEqual(invalidId.body, { status: 'error', message: 'ID inválido' });

  const missing = await request(app)
    .patch(`/news/${missingId}/deactivate`)
    .set(authorization);
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, {
    status: 'error',
    message: 'Noticia no encontrada',
  });
});

test('PATCH /news/:id/deactivate realiza baja lógica, audita y expone removedNewsIds en /sync/changes', async () => {
  const { app, repository, tokens } = setup();
  const targetId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const activeId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccd';
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const deactivated = await request(app)
    .patch(`/news/${targetId}/deactivate`)
    .set(authorization);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.status, 'ok');
  assert.equal(deactivated.body.news.id, targetId);
  assert.equal(deactivated.body.news.active, false);
  assert.equal(deactivated.body.news.version, 6);

  const repeated = await request(app)
    .patch(`/news/${targetId}/deactivate`)
    .set(authorization);
  assert.equal(repeated.status, 404);
  assert.deepEqual(repeated.body, {
    status: 'error',
    message: 'Noticia no encontrada',
  });

  const listAll = await request(app).get('/news').set(authorization);
  assert.equal(listAll.status, 200);
  assert.equal(listAll.body.total, 1);
  assert.equal(listAll.body.items[0].id, activeId);

  const searchDeactivated = await request(app)
    .get('/news?search=Mantenimiento')
    .set(authorization);
  assert.equal(searchDeactivated.status, 200);
  assert.equal(searchDeactivated.body.total, 0);
  assert.deepEqual(searchDeactivated.body.items, []);

  const detail = await request(app).get(`/news/${targetId}`).set(authorization);
  assert.equal(detail.status, 404);

  const audit = await request(app).get('/admin/audit').set(authorization);
  assert.equal(audit.status, 200);
  assert.equal(audit.body.items[0].event, 'NEWS_DEACTIVATED');
  assert.equal(audit.body.items[0].entity, 'news');
  assert.equal(audit.body.items[0].entityId, targetId);

  const sync = await request(app)
    .get('/sync/changes?sinceVersion=5')
    .set(authorization);
  assert.equal(sync.status, 200);
  assert.deepEqual(sync.body.removedNewsIds, [targetId]);
  assert.equal(
    sync.body.news.some((item: { id: string }) => item.id === targetId),
    false,
  );
});

test('Falcón te escucha exige sesión autenticada en categorías, creación, mis casos y seguimiento', async () => {
  const { app } = setup();
  assert.equal((await request(app).get('/complaint-categories')).status, 401);
  assert.equal(
    (
      await request(app).post('/complaints').send({
        type: 'QUEJA',
        categoryCode: 'PROCESOS',
        severity: 'MEDIA',
        subject: 'Caso sin sesión',
        description: 'No debe permitirse sin token.',
      })
    ).status,
    401,
  );
  assert.equal((await request(app).get('/complaints/mine')).status, 401);
  assert.equal(
    (await request(app).get('/complaints/track/FLC-ABCD-1234')).status,
    401,
  );
});

test('POST /complaints rechaza envíos anónimos, tipos o gravedades inválidas y registra caso identificado', async () => {
  const { app, modulesRepository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  const categoriesResponse = await request(app)
    .get('/complaint-categories')
    .set(authorization);
  assert.equal(categoriesResponse.status, 200);
  assert.equal(
    categoriesResponse.body.items.some(
      (item: { code: string }) => item.code === 'SUGERENCIA',
    ),
    false,
  );

  const anonymousAttempt = await request(app)
    .post('/complaints')
    .set(authorization)
    .send({
      type: 'QUEJA',
      categoryCode: 'PROCESOS',
      severity: 'ALTA',
      anonymous: true,
      subject: 'Intento anónimo',
      description: 'Debe rechazarse con 400.',
    });
  assert.equal(anonymousAttempt.status, 400);

  const invalidType = await request(app)
    .post('/complaints')
    .set(authorization)
    .send({
      type: 'OTRO_TIPO',
      categoryCode: 'PROCESOS',
      severity: 'ALTA',
      subject: 'Tipo inválido',
      description: 'Debe rechazarse con 400.',
    });
  assert.equal(invalidType.status, 400);

  const invalidSeverity = await request(app)
    .post('/complaints')
    .set(authorization)
    .send({
      type: 'INCIDENCIA',
      categoryCode: 'PROCESOS',
      severity: 'URGENTE',
      subject: 'Gravedad inválida',
      description: 'Debe rechazarse con 400.',
    });
  assert.equal(invalidSeverity.status, 400);

  const created = await request(app)
    .post('/complaints')
    .set(authorization)
    .send({
      type: 'INCIDENCIA',
      categoryCode: 'PROCESOS',
      severity: 'ALTA',
      subject: 'Incidencia identificada sintética',
      description: 'Descripción sintética con usuario autenticado.',
      remitenteUsuarioId: 99,
      userId: 99,
    });
  assert.equal(created.status, 201);
  assert.equal(modulesRepository.complaintActor?.userId, 10);
  assert.deepEqual(modulesRepository.lastCreatedComplaintInput, {
    type: 'INCIDENCIA',
    categoryCode: 'PROCESOS',
    severity: 'ALTA',
    subject: 'Incidencia identificada sintética',
    description: 'Descripción sintética con usuario autenticado.',
  });
  assert.deepEqual(created.body.complaint, {
    id: complaintView.id,
    folio: complaintView.folio,
    type: 'INCIDENCIA',
    reportedSeverity: 'ALTA',
    severity: 'ALTA',
    status: 'RECEIVED',
    createdAt: complaintView.createdAt,
  });
});

test('GET /complaints/mine y GET /complaints/track/:folio garantizan aislamiento de confidencialidad', async () => {
  const { app, repository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  const mine = await request(app).get('/complaints/mine').set(authorization);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.total, 1);
  assert.equal(mine.body.items.length, 1);
  assert.equal(mine.body.items[0].folio, 'FLC-ABCD-1234');
  assert.deepEqual(mine.body.items[0].submitter, {
    userId: 10,
    employeeNumber: 'FALCON001',
    name: 'Usuario de prueba',
    email: 'falcon001@example.test',
    area: 'TI',
    position: 'Analista',
  });

  const ownTrack = await request(app)
    .get('/complaints/track/FLC-ABCD-1234')
    .set(authorization);
  assert.equal(ownTrack.status, 200);
  assert.deepEqual(Object.keys(ownTrack.body.complaint).sort(), [
    'folio',
    'followUpNote',
    'reportedSeverity',
    'resolvedAt',
    'severity',
    'status',
    'statusName',
    'type',
    'updatedAt',
  ]);
  assert.equal('remitenteUsuarioId' in ownTrack.body.complaint, false);

  const foreignTrack = await request(app)
    .get('/complaints/track/FLC-WXYZ-5678')
    .set(authorization);
  assert.equal(foreignTrack.status, 404);

  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const adminTrack = await request(app)
    .get('/complaints/track/FLC-WXYZ-5678')
    .set(authorization);
  assert.equal(adminTrack.status, 200);
  assert.equal(adminTrack.body.complaint.folio, 'FLC-WXYZ-5678');
});

test('histórico anónimo se reserva a administración y permite PDF sin clasificaciones inventadas', async () => {
  const { app, repository, modulesRepository, tokens } = setup();
  const historic: ComplaintView = {
    ...complaintView,
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddf',
    folio: 'FLC-HIST-1234',
    anonymous: true,
    type: null,
    reportedSeverity: null,
    severity: null,
    submitter: null,
  };
  modulesRepository.complaints.push(historic);
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  const mine = await request(app).get('/complaints/mine').set(authorization);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.items.some((item: ComplaintView) => item.id === historic.id), false);
  assert.equal((await request(app).get(`/complaints/track/${historic.folio}`).set(authorization)).status, 404);
  assert.equal((await request(app).get(`/admin/complaints/${historic.id}`).set(authorization)).status, 403);

  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const inbox = await request(app).get('/admin/complaints').set(authorization);
  assert.equal(inbox.status, 200);
  const item = inbox.body.items.find((entry: ComplaintView) => entry.id === historic.id);
  assert.equal(item.submitter, null);
  assert.equal(item.anonymous, true);
  assert.equal(item.type, null);
  assert.equal(item.severity, null);
  assert.equal((await request(app).get(`/admin/complaints/${historic.id}`).set(authorization)).status, 200);
  const pdf = await request(app).get(`/admin/complaints/${historic.id}/report.pdf`).set(authorization);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers['content-type'], /application\/pdf/);
  assert.equal((await request(app).get('/admin/complaints/report.pdf').set(authorization)).status, 200);
});

test('administración de quejas es exclusiva de administrador, soporta filtros/summary y reclasificación', async () => {
  const { app, repository, modulesRepository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  for (const forbiddenRole of [
    'colaborador',
    'responsable_quejas',
    'director',
    'capital_humano',
    'editor_noticias',
    'auditor',
  ] as const) {
    repository.sessionUser = { ...collaborator, role: forbiddenRole };
    assert.equal(
      (await request(app).get('/admin/complaints').set(authorization)).status,
      403,
      `GET /admin/complaints debe rechazar rol ${forbiddenRole}`,
    );
    assert.equal(
      (
        await request(app)
          .get(`/admin/complaints/${complaintView.id}`)
          .set(authorization)
      ).status,
      403,
      `GET /admin/complaints/:id debe rechazar rol ${forbiddenRole}`,
    );
    assert.equal(
      (
        await request(app)
          .patch(`/admin/complaints/${complaintView.id}/status`)
          .set(authorization)
          .send({ statusCode: 'UNDER_REVIEW' })
      ).status,
      403,
      `PATCH /admin/complaints/:id/status debe rechazar rol ${forbiddenRole}`,
    );
  }

  repository.sessionUser = { ...collaborator, role: 'administrador' };

  const filtered = await request(app)
    .get(
      '/admin/complaints?severity=ALTA&type=QUEJA&status=RECEIVED&category=procesos&from=2026-11-01&to=2026-11-30',
    )
    .set(authorization);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.total, 1);
  assert.deepEqual(modulesRepository.lastComplaintFilters, {
    severity: 'ALTA',
    type: 'QUEJA',
    status: 'RECEIVED',
    category: 'PROCESOS',
    from: '2026-11-01',
    to: '2026-11-30',
  });
  assert.deepEqual(filtered.body.summary, {
    bySeverity: { BAJA: 0, MEDIA: 0, ALTA: 1, CRITICA: 0 },
    byStatus: { RECEIVED: 1, UNDER_REVIEW: 0, RESOLVED: 0, CLOSED: 0 },
  });

  assert.equal(
    (
      await request(app)
        .get('/admin/complaints?severity=INVALIDA')
        .set(authorization)
    ).status,
    400,
  );
  assert.equal(
    (
      await request(app)
        .get('/admin/complaints?from=2026-12-01&to=2026-11-01')
        .set(authorization)
    ).status,
    400,
  );

  const detail = await request(app)
    .get(`/admin/complaints/${complaintView.id}`)
    .set(authorization);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.complaint.submitter.employeeNumber, 'FALCON001');

  assert.equal(
    (
      await request(app)
        .patch(`/admin/complaints/${complaintView.id}/status`)
        .set(authorization)
        .send({})
    ).status,
    400,
  );

  const updated = await request(app)
    .patch(`/admin/complaints/${complaintView.id}/status`)
    .set(authorization)
    .send({
      statusCode: 'RESOLVED',
      severity: 'CRITICA',
      followUpNote: 'Atendido de forma prioritaria por Administración.',
    });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.complaint.folio, complaintView.folio);
  assert.equal(updated.body.complaint.status.code, 'RESOLVED');
  assert.equal(updated.body.complaint.severity, 'CRITICA');
  assert.equal(updated.body.complaint.reportedSeverity, 'ALTA');
  assert.equal(
    updated.body.complaint.followUpNote,
    'Atendido de forma prioritaria por Administración.',
  );
  assert.ok(updated.body.complaint.resolvedAt);
});

test('exportación de reportes PDF en Falcón te escucha es exclusiva de administrador, genera buffers %PDF- y audita', async () => {
  const { app, repository, modulesRepository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const authorization = { Authorization: `Bearer ${token}` };

  assert.equal(
    (await request(app).get('/admin/complaints/report.pdf')).status,
    401,
  );
  assert.equal(
    (
      await request(app).get(
        `/admin/complaints/${complaintView.id}/report.pdf`,
      )
    ).status,
    401,
  );

  for (const forbiddenRole of [
    'colaborador',
    'responsable_quejas',
    'director',
    'auditor',
  ] as const) {
    repository.sessionUser = { ...collaborator, role: forbiddenRole };
    assert.equal(
      (
        await request(app)
          .get('/admin/complaints/report.pdf')
          .set(authorization)
      ).status,
      403,
      `GET /admin/complaints/report.pdf debe rechazar rol ${forbiddenRole}`,
    );
    assert.equal(
      (
        await request(app)
          .get(`/admin/complaints/${complaintView.id}/report.pdf`)
          .set(authorization)
      ).status,
      403,
      `GET /admin/complaints/:id/report.pdf debe rechazar rol ${forbiddenRole}`,
    );
  }

  repository.sessionUser = { ...collaborator, role: 'administrador' };

  const summaryPdf = await request(app)
    .get('/admin/complaints/report.pdf?severity=ALTA')
    .set(authorization)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
  assert.equal(summaryPdf.status, 200);
  assert.match(String(summaryPdf.headers['content-type']), /^application\/pdf/);
  assert.equal(summaryPdf.headers['cache-control'], 'no-store');
  assert.equal(summaryPdf.headers['referrer-policy'], 'no-referrer');
  assert.match(
    String(summaryPdf.headers['content-disposition']),
    /^attachment; filename="falcon-te-escucha-reporte-\d{8}\.pdf"$/,
  );
  assert.ok(Buffer.isBuffer(summaryPdf.body));
  assert.equal(summaryPdf.body.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.equal(modulesRepository.exportedReports.length, 1);
  assert.deepEqual(modulesRepository.exportedReports[0]?.details, {
    scope: 'summary',
    filters: { severity: 'ALTA' },
    totalItems: 1,
  });

  const detailPdf = await request(app)
    .get(`/admin/complaints/${complaintView.id}/report.pdf`)
    .set(authorization)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
  assert.equal(detailPdf.status, 200);
  assert.match(String(detailPdf.headers['content-type']), /^application\/pdf/);
  assert.equal(detailPdf.headers['cache-control'], 'no-store');
  assert.equal(detailPdf.headers['referrer-policy'], 'no-referrer');
  assert.equal(
    detailPdf.headers['content-disposition'],
    `attachment; filename="falcon-te-escucha-${complaintView.folio}.pdf"`,
  );
  assert.ok(Buffer.isBuffer(detailPdf.body));
  assert.equal(detailPdf.body.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.equal(modulesRepository.exportedReports.length, 2);
  assert.deepEqual(modulesRepository.exportedReports[1]?.details, {
    scope: 'single',
    complaintId: complaintView.id,
    folio: complaintView.folio,
    totalItems: 1,
  });

  assert.equal(
    (
      await request(app)
        .get('/admin/complaints/no-es-uuid/report.pdf')
        .set(authorization)
    ).status,
    400,
  );
  assert.equal(
    (
      await request(app)
        .get('/admin/complaints/99999999-9999-4999-8999-999999999999/report.pdf')
        .set(authorization)
    ).status,
    404,
  );
});

test('PDF exige sesión vigente y rol autorizado, incluso con ticket en URL', async () => {
  const { app, repository, modulesRepository, tokens } = setup();
  const adminToken = tokens.sign({ userId: 10, tokenVersion: 0 });
  const endpoints = ['/admin/complaints/report.pdf?ticket=stolen',
    `/admin/complaints/${complaintView.id}/report.pdf?ticket=stolen`];
  for (const url of endpoints) {
    assert.equal((await request(app).get(url)).status, 401);
    assert.equal((await request(app).get(url).set('Authorization', 'Bearer invalid')).status, 401);
    assert.equal((await request(app).get(url).set('Authorization', `Bearer ${adminToken}`)).status, 403);
  }
  repository.sessionUser = { ...collaborator, role: 'administrador', tokenVersion: 1 };
  assert.equal((await request(app).get(endpoints[0]!).set('Authorization', `Bearer ${adminToken}`)).status, 401);
  repository.sessionUser = null;
  assert.equal((await request(app).get(endpoints[0]!).set('Authorization', `Bearer ${adminToken}`)).status, 401);
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  assert.equal((await request(app).get('/admin/complaints/report.pdf').set('Authorization', `Bearer ${adminToken}`)).status, 200);
  assert.equal((await request(app).post('/admin/complaints/report-ticket').set('Authorization', `Bearer ${adminToken}`).send({scope:'summary'})).status, 404);
  assert.equal(modulesRepository.exportedReports.length, 1);
});

test('auditor puede consultar bitácora paginada y colaborador no', async () => {
  const { app, repository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  assert.equal((await request(app).get('/admin/audit')
    .set('Authorization', `Bearer ${token}`)).status, 403);
  repository.sessionUser = { ...collaborator, role: 'auditor' };
  const response = await request(app).get('/admin/audit?page=1&pageSize=10')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.equal(response.body.total, 1);
});


test('auditor recibe eventos técnicos redactados, sin elevar alcance desde query', async () => {
  const { app, repository, modulesRepository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const endpoint = '/admin/audit?page=1&pageSize=10&scope=full';
  await request(app).get(endpoint).expect(401);
  repository.sessionUser = { ...collaborator, role: 'colaborador' };
  await request(app).get(endpoint).set('Authorization', `Bearer ${token}`).expect(403);
  repository.sessionUser = { ...collaborator, role: 'auditor' };
  const restricted = await request(app).get(endpoint).set('Authorization', `Bearer ${token}`).expect(200);
  assert.equal(restricted.body.items[0].actorEmployeeNumber, null);
  assert.equal(restricted.body.items[0].entityId, null);
  assert.deepEqual(restricted.body.items[0].details, {});
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const full = await request(app).get(endpoint).set('Authorization', `Bearer ${token}`).expect(200);
  assert.equal(full.body.items[0].actorEmployeeNumber, modulesRepository.auditEvents[0]?.actorEmployeeNumber);
  assert.deepEqual(full.body.items[0].details, { version: 5 });
});


test('sync sólo entrega campos autorizados del directorio y conserva el perfil propio', async () => {
  const { app, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  const response = await request(app).get('/sync/changes?sinceVersion=3').set('Authorization', `Bearer ${token}`).expect(200);
  assert.equal(response.body.serverVersion, 4);
  assert.equal(response.body.profile.employeeNumber, collaborator.employeeNumber);
  assert.deepEqual(Object.keys(response.body.directory[0]).sort(), ['area', 'email', 'id', 'name', 'position']);
  assert.doesNotMatch(JSON.stringify(response.body.directory), /SECRET_EMPLOYEE|administrador|userActive/);
});

test('admin conserva acceso al listado administrativo y colaborador no', async () => {
  const { app, repository, tokens } = setup();
  const token = tokens.sign({ userId: 10, tokenVersion: 0 });
  await request(app).get('/admin/collaborators').set('Authorization', `Bearer ${token}`).expect(403);
  repository.sessionUser = { ...collaborator, role: 'administrador' };
  const result = await request(app).get('/admin/collaborators').set('Authorization', `Bearer ${token}`).expect(200);
  assert.equal(result.body.items[0].employeeNumber, 'FALCON001');
  assert.equal(result.body.items[0].role, 'colaborador');
});


test('directorio y sincronización sólo publican correo de dominios aprobados', async () => {
  const previous = process.env.FALCON_CORPORATE_EMAIL_DOMAINS;
  process.env.FALCON_CORPORATE_EMAIL_DOMAINS = 'example.test';
  try {
    const { app, tokens } = setup();
    const token = tokens.sign({ userId: 10, tokenVersion: 0 });
    const directory = await request(app).get('/directory').set('Authorization', `Bearer ${token}`).expect(200);
    const sync = await request(app).get('/sync/changes?sinceVersion=0').set('Authorization', `Bearer ${token}`).expect(200);
    assert.equal(directory.body.items[0].email, 'falcon001@example.test');
    assert.equal(sync.body.directory[0].email, 'a@example.test');
    process.env.FALCON_CORPORATE_EMAIL_DOMAINS = 'otro.test';
    const restricted = await request(app).get('/directory').set('Authorization', `Bearer ${token}`).expect(200);
    const restrictedSync = await request(app).get('/sync/changes?sinceVersion=0').set('Authorization', `Bearer ${token}`).expect(200);
    assert.equal(restricted.body.items[0].email, null);
    assert.equal(restrictedSync.body.directory[0].email, null);
  } finally {
    if (previous === undefined) delete process.env.FALCON_CORPORATE_EMAIL_DOMAINS;
    else process.env.FALCON_CORPORATE_EMAIL_DOMAINS = previous;
  }
});
