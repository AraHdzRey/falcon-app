import assert from 'node:assert/strict';
import Module from 'node:module';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  createAdminComplaintCategory,
  fetchAdminComplaintCategories,
  updateAdminComplaintCategory,
} from '../src/api/client';
import { PILOT_ROLES, formatRoleLabel } from '../src/features/administration/model';
import { DEFAULT_COMPLAINT_CATEGORIES, selectableComplaintCategories } from '../src/features/complaints/model';

const rnw = require('react-native-web');

function withReactNativeWeb<T>(fn: () => T): T {
  const mod = Module as unknown as {
    _load: (request: string, parent: unknown, isMain: boolean) => unknown;
  };
  const originalLoad = mod._load;
  mod._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === 'react-native') return rnw;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return fn();
  } finally {
    mod._load = originalLoad;
  }
}

test('etiqueta visible de auditor es Administrador Técnico (TI) sin mostrar Auditor', () => {
  assert.equal(formatRoleLabel('auditor'), 'Administrador Técnico (TI)');
  const entry = PILOT_ROLES.find((item) => item.value === 'auditor');
  assert.equal(entry?.label, 'Administrador Técnico (TI)');
  assert.equal(PILOT_ROLES.some((item) => /\bauditor\b/i.test(item.label)), false);

  const MiPerfilScreen = withReactNativeWeb(
    () => require('../src/screens/mi-perfil.screen').default as React.ComponentType<{
      name: string;
      employeeNumber: string;
      role: string;
    }>,
  );
  const profileHtml = withReactNativeWeb(() =>
    renderToStaticMarkup(
      React.createElement(MiPerfilScreen, {
        name: 'Andrea Salgado Reyes',
        employeeNumber: 'TI006',
        role: 'auditor',
      }),
    ),
  );
  assert.match(profileHtml, /Administrador Técnico \(TI\)/);
  assert.doesNotMatch(profileHtml, /(?:^|[^a-záéíóúñ])Auditor(?:[^a-záéíóúñ]|$)/i);
});

test('selectableComplaintCategories incluye categorías nuevas creadas en caliente y excluye históricas', () => {
  const custom = { code: 'SEGURIDAD_HIGIENE', name: 'Seguridad e higiene' };
  const legacy = { code: 'PROCESOS', name: 'Procesos' };
  const result = selectableComplaintCategories([legacy, custom, ...DEFAULT_COMPLAINT_CATEGORIES]);
  assert.deepEqual(result, [...DEFAULT_COMPLAINT_CATEGORIES, custom]);
  assert.equal(result.some((item) => item.code === 'PROCESOS'), false);
});

test('PanelTecnicoTiScreen y CatalogosPanel renderizan bloques de catálogos y bitácora con Administrador Técnico (TI)', () => {
  const mod = withReactNativeWeb(
    () => require('../src/screens/panel-tecnico-ti.screen') as {
      default: React.ComponentType<{ token: string; isOnline: boolean }>;
      CatalogosPanel: React.ComponentType<{
        categories: Array<{
          id: number;
          code: string;
          name: string;
          active: boolean;
          createdAt: string;
          updatedAt: string;
        }>;
        loading: boolean;
        saving: boolean;
        isOnline: boolean;
        codeInput: string;
        nameInput: string;
        editingId: number | null;
        editingName: string;
        error: string;
        message: string;
        onChangeCode: (value: string) => void;
        onChangeName: (value: string) => void;
        onCreate: () => void;
        onRefresh: () => void;
        onStartEdit: () => void;
        onChangeEditingName: (value: string) => void;
        onSaveEdit: () => void;
        onCancelEdit: () => void;
        onToggleActive: () => void;
      }>;
    },
  );

  const PanelTecnicoTiScreen = mod.default;
  const CatalogosPanel = mod.CatalogosPanel;

  const screenHtml = withReactNativeWeb(() =>
    renderToStaticMarkup(React.createElement(PanelTecnicoTiScreen, { token: 'token-ti', isOnline: true })),
  );
  assert.match(screenHtml, /Panel Técnico TI/);
  assert.match(screenHtml, /Rol: Administrador Técnico \(TI\)/);
  assert.match(screenHtml, /Catálogos de Falcón te escucha/);
  assert.match(screenHtml, /Bitácora Técnica de Auditoría/);
  assert.doesNotMatch(screenHtml, /(?:^|[^a-záéíóúñ])Auditor(?:[^a-záéíóúñ]|$)/);

  const catalogHtml = withReactNativeWeb(() =>
    renderToStaticMarkup(
      React.createElement(CatalogosPanel, {
        categories: [
          {
            id: 1,
            code: 'COMEDOR',
            name: 'Comedor',
            active: true,
            createdAt: '2026-11-30T12:00:00.000Z',
            updatedAt: '2026-11-30T12:00:00.000Z',
          },
          {
            id: 6,
            code: 'SEGURIDAD_HIGIENE',
            name: 'Seguridad e higiene',
            active: false,
            createdAt: '2026-12-01T12:00:00.000Z',
            updatedAt: '2026-12-01T12:00:00.000Z',
          },
        ],
        loading: false,
        saving: false,
        isOnline: true,
        codeInput: '',
        nameInput: '',
        editingId: null,
        editingName: '',
        error: '',
        message: '',
        onChangeCode: () => {},
        onChangeName: () => {},
        onCreate: () => {},
        onRefresh: () => {},
        onStartEdit: () => {},
        onChangeEditingName: () => {},
        onSaveEdit: () => {},
        onCancelEdit: () => {},
        onToggleActive: () => {},
      }),
    ),
  );
  assert.match(catalogHtml, /COMEDOR/);
  assert.match(catalogHtml, /SEGURIDAD_HIGIENE/);
  assert.match(catalogHtml, /Seguridad e higiene/);
  assert.match(catalogHtml, /Crear categoría/);
  assert.match(catalogHtml, /Desactivar/);
  assert.match(catalogHtml, /Activar/);
});

test('cliente API de catálogos administrativos valida entradas, crea y actualiza categorías', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://10.0.0.1:3000';
  try {
    await assert.rejects(
      createAdminComplaintCategory('token-ti', { code: '123-bad', name: 'Prueba' }),
      /MAYÚSCULAS y guion bajo/,
    );

    const sample = {
      id: 7,
      code: 'SEGURIDAD_HIGIENE',
      name: 'Seguridad e higiene',
      active: true,
      createdAt: '2026-12-01T12:00:00.000Z',
      updatedAt: '2026-12-01T12:00:00.000Z',
    };

    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/admin/complaint-categories') && (!init?.method || init.method === 'GET')) {
        return Response.json({ status: 'ok', items: [sample], total: 1 });
      }
      if (url.endsWith('/admin/complaint-categories') && init?.method === 'POST') {
        return Response.json({ status: 'ok', category: sample }, { status: 201 });
      }
      if (url.endsWith('/admin/complaint-categories/7') && init?.method === 'PATCH') {
        return Response.json(
          { status: 'error', message: 'No puedes desactivar la última categoría activa' },
          { status: 400 },
        );
      }
      throw new Error('Unexpected fetch');
    };

    const list = await fetchAdminComplaintCategories('token-ti');
    assert.equal(list.length, 1);
    assert.equal(list[0]?.code, 'SEGURIDAD_HIGIENE');

    const created = await createAdminComplaintCategory('token-ti', {
      code: 'seguridad_higiene',
      name: 'Seguridad e higiene',
    });
    assert.equal(created.code, 'SEGURIDAD_HIGIENE');

    await assert.rejects(
      updateAdminComplaintCategory('token-ti', 7, { active: false }),
      /última categoría activa/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalUrl;
  }
});
