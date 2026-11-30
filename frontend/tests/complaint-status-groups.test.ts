import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPLAINT_STATUS_GROUPS, COMPLAINT_STATUS_OPTIONS, getAdministrativeStatusNote,
  getComplaintStatusLabel, statusCodesForGroup, type AdminComplaintsResponse, type ComplaintRecord } from '../src/features/complaints/model';
import { apiFiltersForView, exportComplaintPdfsForView, fetchAdminComplaintsForView } from '../src/features/complaints/grouped-admin';
import { visibleComplaintCounts } from '../src/features/admin/dashboard';

test('los cuatro códigos conservan sus transiciones con tres etiquetas visibles', () => {
  assert.deepEqual(COMPLAINT_STATUS_OPTIONS.map(({ value }) => value), ['RECEIVED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED']);
  assert.deepEqual(['RECEIVED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'].map((code) => getComplaintStatusLabel(code)),
    ['Caso abierto', 'En revisión', 'En revisión', 'Cerrado']);
  assert.deepEqual(COMPLAINT_STATUS_GROUPS.map(({ label }) => label), ['Caso abierto', 'En revisión', 'Cerrado']);
  assert.equal(getAdministrativeStatusNote('RESOLVED'), 'Atendido, pendiente de cierre formal');
  assert.equal(getAdministrativeStatusNote('UNDER_REVIEW'), null);
  assert.equal(getComplaintStatusLabel('HISTORICAL', 'Histórico'), 'Histórico');
  assert.deepEqual(statusCodesForGroup('IN_REVIEW'), ['UNDER_REVIEW', 'RESOLVED']);
});

test('el dashboard agrupa en revisión sin perder ni alterar conteos', () => {
  const complaints = { open: 2, inProgress: 3, resolved: 4, closed: 5,
    severity: { low: 0, medium: 0, high: 0, critical: 0, unclassified: 0 } };
  const original = structuredClone(complaints);
  const groups = visibleComplaintCounts(complaints);
  assert.deepEqual(groups, { open: 2, inReview: 7, closed: 5 });
  assert.equal(groups.open + groups.inReview + groups.closed, 14);
  assert.deepEqual(complaints, original);
});

test('el filtro agrupado consulta los dos valores internos y combina bandeja y resumen', async () => {
  const sent: string[] = [];
  const makeItem = (id: string, createdAt: string, status: 'UNDER_REVIEW' | 'RESOLVED'): ComplaintRecord => ({
    id, createdAt, updatedAt: createdAt, folio: 'FLC-TEST-0001', type: null,
    category: { code: 'OTRO', name: 'Otro' }, reportedSeverity: null, severity: null,
    status: { code: status, name: 'En revisión' }, anonymous: false,
    subject: 'Prueba', description: 'Ficticio', followUpNote: null, resolvedAt: null, submitter: null,
  });
  const summary = (status: 'UNDER_REVIEW' | 'RESOLVED'): AdminComplaintsResponse => ({
    items: status === 'UNDER_REVIEW' ? [makeItem('a', '2026-11-01 11:00:00.000001+00', status)]
      : [makeItem('b', '2026-11-01 11:00:00.000002+00', status)],
    total: 1, page: 1, pageSize: 50,
    summary: { bySeverity: { BAJA: 1, MEDIA: 0, ALTA: 0, CRITICA: 0 },
      byStatus: { RECEIVED: 0, UNDER_REVIEW: status === 'UNDER_REVIEW' ? 1 : 0, RESOLVED: status === 'RESOLVED' ? 1 : 0, CLOSED: 0 } },
  });
  const result = await fetchAdminComplaintsForView('synthetic', { status: 'IN_REVIEW', type: 'QUEJA' }, async (_token, filters, page, pageSize) => {
    assert.equal(page, 1); assert.equal(pageSize, 50); assert.equal(filters?.type, 'QUEJA');
    sent.push(filters?.status ?? '');
    return summary(filters!.status as 'UNDER_REVIEW' | 'RESOLVED');
  });
  assert.deepEqual(sent.sort(), ['RESOLVED', 'UNDER_REVIEW']);
  assert.deepEqual(result.items.map((item) => item.id), ['b', 'a']);
  assert.equal(result.total, 2); assert.equal(result.summary.bySeverity.BAJA, 2);
  assert.deepEqual(result.summary.byStatus, { RECEIVED: 0, UNDER_REVIEW: 1, RESOLVED: 1, CLOSED: 0 });
  assert.deepEqual(apiFiltersForView({ status: 'IN_REVIEW', severity: 'ALTA' }), [
    { severity: 'ALTA', status: 'UNDER_REVIEW' }, { severity: 'ALTA', status: 'RESOLVED' },
  ]);
  assert.deepEqual(apiFiltersForView({ status: 'RECEIVED' }), [{ status: 'RECEIVED' }]);
  assert.deepEqual(apiFiltersForView({ status: 'CLOSED' }), [{ status: 'CLOSED' }]);
});

test('si un caso aparece en ambas consultas se solicita actualizar en vez de duplicarlo', async () => {
  const item = { id: 'same', createdAt: '2026-11-01T00:00:00Z', status: { code: 'UNDER_REVIEW', name: 'En revisión' } } as ComplaintRecord;
  const page: AdminComplaintsResponse = { items: [item], total: 1, page: 1, pageSize: 50,
    summary: { bySeverity: { BAJA: 0, MEDIA: 0, ALTA: 0, CRITICA: 0 },
      byStatus: { RECEIVED: 0, UNDER_REVIEW: 1, RESOLVED: 0, CLOSED: 0 } } };
  await assert.rejects(fetchAdminComplaintsForView('synthetic', { status: 'IN_REVIEW' }, async (_token, filters) => ({ ...page, items: [{ ...item, status: { code: filters!.status!, name: 'En revisión' } }] })), /estados cambiaron/);
});


test('PDF de En revisión genera dos URL filtradas sin token', async () => {
  const original = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://192.0.2.1:3000';
  try {
    const exported: string[] = [];
    await exportComplaintPdfsForView('synthetic-jwt', { status: 'IN_REVIEW', type: 'QUEJA' }, async (url, token) => {
      assert.equal(token, 'synthetic-jwt');
      assert.equal(url.includes(token), false);
      exported.push(url);
    });
    assert.equal(exported.length, 2);
    assert.match(exported[0]!, /status=UNDER_REVIEW/);
    assert.match(exported[1]!, /status=RESOLVED/);
    assert.ok(exported.every((url) => url.includes('type=QUEJA')));
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = original;
  }
});
