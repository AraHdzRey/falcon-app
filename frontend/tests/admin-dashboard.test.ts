import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAreaChartBars,
  canShowAdminDashboard,
  DashboardError,
  fetchAdminDashboard,
  parseDashboardSummary,
} from '../src/features/admin/dashboard';

const summary = { news: { published: 2, retired: 1 }, directory: { active: 12 },
  complaints: { total: 6, categories: [{ code: 'COMEDOR', name: 'Comedor', count: 6 }],
    byArea: [
      { area: 'Operaciones', total: 4, active: 2, highOrCritical: 2 },
      { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 0 },
    ],
    responseTime: { averageMinutes: null, sampleSize: 0, definition: 'Sin datos' }, businessDeadline: { provisional: true, active: 6, overdue: 2, within: 4, nextDueAt: null, asOf: '2026-11-30T18:00:00Z' }, open: 1, inProgress: 2, resolved: 3, closed: 0,
    severity: { low: 1, medium: 2, high: 2, critical: 0, unclassified: 1 } } };

test('solo administrador accede a la navegación del dashboard', () => {
  assert.equal(canShowAdminDashboard('administrador'), true);
  for (const role of ['colaborador', 'editor_noticias', 'capital_humano', 'TI', '']) assert.equal(canShowAdminDashboard(role), false);
});

test('valida indicadores reales, incluyendo cero y clasificación desconocida', () => {
  assert.deepEqual(parseDashboardSummary({ summary }), summary);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, news: { published: -1 } } }), DashboardError);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, complaints: { ...summary.complaints, severity: {} } } }), DashboardError);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, complaints: { ...summary.complaints, categories: [{ code: 'COMEDOR', name: 'Comedor', count: 5 }] } } }), DashboardError);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, complaints: { ...summary.complaints, byArea: [{ area: 'Operaciones', total: 5, active: 1, highOrCritical: 0 }] } } }), DashboardError);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, complaints: { ...summary.complaints, byArea: [{ area: 'Operaciones', total: 6, active: 7, highOrCritical: 0 }] } } }), DashboardError);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, complaints: { ...summary.complaints, byArea: [{ area: 'Operaciones', total: 6, active: 1, highOrCritical: 7 }] } } }), DashboardError);
  assert.throws(() => parseDashboardSummary({ summary: { ...summary, complaints: { ...summary.complaints, businessDeadline: { ...summary.complaints.businessDeadline, overdue: 7 } } } }), DashboardError);
});

test('calcula anchos proporcionales al máximo, porcentajes e indicador de gravedad para barras por área', () => {
  const bars = buildAreaChartBars(
    [
      { area: 'Operaciones', total: 4, active: 2, highOrCritical: 2 },
      { area: 'Calidad', total: 2, active: 1, highOrCritical: 0 },
      { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 1 },
    ],
    8,
  );
  assert.deepEqual(bars, [
    { area: 'Operaciones', total: 4, active: 2, highOrCritical: 2, widthPercent: 100, sharePercent: 50, hasHighSeverity: true },
    { area: 'Calidad', total: 2, active: 1, highOrCritical: 0, widthPercent: 50, sharePercent: 25, hasHighSeverity: false },
    { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 1, widthPercent: 50, sharePercent: 25, hasHighSeverity: true },
  ]);
  assert.deepEqual(buildAreaChartBars([], 0), []);
});

test('dashboard usa Bearer y distingue sesión revocada, permisos y fallo de red', async () => {
  const original = globalThis.fetch;
  const originalUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://10.0.0.1:3000';
  try {
    let status = 200;
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input).endsWith('/admin/dashboard'), true);
      assert.equal(String(input).includes('dummy-token'), false);
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer dummy-token');
      return new Response(JSON.stringify({ summary }), { status });
    };
    assert.deepEqual(await fetchAdminDashboard('dummy-token'), summary);
    status = 401;
    await assert.rejects(fetchAdminDashboard('dummy-token'), (error: unknown) => error instanceof DashboardError && error.kind === 'session');
    status = 403;
    await assert.rejects(fetchAdminDashboard('dummy-token'), (error: unknown) => error instanceof DashboardError && error.kind === 'permission');
    globalThis.fetch = async () => { throw new Error('offline'); };
    await assert.rejects(fetchAdminDashboard('dummy-token'), (error: unknown) => error instanceof DashboardError && error.kind === 'network');
  } finally {
    globalThis.fetch = original;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalUrl;
  }
});
