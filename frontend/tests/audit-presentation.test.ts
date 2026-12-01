import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatAuditEvent,
  formatAuditEntity,
  formatAuditDate,
} from '../src/features/audit/model';

test('auditoria traduce los ocho eventos tecnicos autorizados', () => {
  const expected = {
    ADMIN_LOGIN: 'Inicio de sesión administrativo',
    COLLABORATOR_CREATED: 'Colaborador registrado',
    COLLABORATOR_UPDATED: 'Colaborador actualizado',
    COLLABORATOR_DEACTIVATED: 'Colaborador desactivado',
    COLLABORATOR_REACTIVATED: 'Colaborador reactivado',
    ROLE_CHANGED: 'Cambio de rol',
    NEWS_PUBLISHED: 'Noticia publicada',
    NEWS_UPDATED: 'Noticia actualizada',
    COMPLAINT_CATEGORY_CREATED: 'Categoría de reporte creada',
    COMPLAINT_CATEGORY_UPDATED: 'Categoría de reporte actualizada',
  };

  for (const [event, label] of Object.entries(expected)) {
    assert.equal(formatAuditEvent(event), label);
  }
});

test('auditoria traduce las entidades autorizadas', () => {
  assert.equal(formatAuditEntity('session'), 'Sesiones');
  assert.equal(formatAuditEntity('collaborator'), 'Colaboradores');
  assert.equal(formatAuditEntity('news'), 'Noticias');
  assert.equal(formatAuditEntity('categoria_queja'), 'Catálogo de Falcón te escucha');
});

test('auditoria presenta valores desconocidos de manera controlada', () => {
  for (const event of [
    '',
    'UNKNOWN_EVENT',
    'COMPLAINT_CREATED',
    '__proto__',
    'constructor',
  ]) {
    assert.equal(
      formatAuditEvent(event),
      'Evento no clasificado',
    );
  }

  for (const entity of [
    '',
    'unknown',
    'complaint',
    '__proto__',
    'constructor',
  ]) {
    assert.equal(
      formatAuditEntity(entity),
      'Módulo no clasificado',
    );
  }
});

test('auditoria presenta fechas en formato local de 24 horas', () => {
  const localDate = new Date(2026, 0, 15, 18, 5, 9);

  assert.equal(
    formatAuditDate(localDate.toISOString()),
    '15/01/2026 · 18:05:09',
  );
});

test('auditoria presenta correctamente medianoche', () => {
  const localDate = new Date(2026, 0, 1, 0, 0, 0);

  assert.equal(
    formatAuditDate(localDate.toISOString()),
    '01/01/2026 · 00:00:00',
  );
});

test('auditoria controla fechas invalidas sin provocar errores', () => {
  assert.equal(
    formatAuditDate('fecha-invalida'),
    'Fecha no disponible',
  );

  assert.equal(
    formatAuditDate(''),
    'Fecha no disponible',
  );
});
