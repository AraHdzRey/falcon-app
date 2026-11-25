import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canOpenAdministration,
  canOpenTechnicalSupport,
  resolveInterfaceProfile,
} from '../src/features/auth/interface-profile';

test('resuelve los tres perfiles de interfaz', () => {
  assert.equal(resolveInterfaceProfile('colaborador'), 'usuario');
  assert.equal(resolveInterfaceProfile('administrador'), 'administrador');
  assert.equal(resolveInterfaceProfile('ti'), 'ti');
});

test('solo el administrador abre su modulo', () => {
  assert.equal(canOpenAdministration('administrador'), true);
  assert.equal(canOpenAdministration('colaborador'), false);
  assert.equal(canOpenAdministration('ti'), false);
});

test('solo TI abre su modulo', () => {
  assert.equal(canOpenTechnicalSupport('ti'), true);
  assert.equal(canOpenTechnicalSupport('administrador'), false);
  assert.equal(canOpenTechnicalSupport('colaborador'), false);
});

test('roles heredados mantienen interfaz general', () => {
  for (const role of [
    'capital_humano',
    'responsable_quejas',
    'editor_noticias',
    'director',
    'auditor',
  ]) {
    assert.equal(resolveInterfaceProfile(role), 'usuario');
  }
});