import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PILOT_ROLES,
  canChoosePilotRole,
  isValidCollaboratorId,
  validateCollaboratorForm,
  validateCreateCollaboratorForm,
} from '../src/features/administration/model';

const validForm = {
  name: 'Colaboradora de prueba',
  email: 'usuario@example.test',
  position: 'Analista',
  area: 'TI',
  role: 'colaborador',
};

test('el formulario muestra exclusivamente los roles canónicos', () => {
  assert.deepEqual(
    PILOT_ROLES.map((item) => item.value),
    ['colaborador', 'administrador', 'capital_humano', 'responsable_quejas', 'editor_noticias', 'director', 'auditor'],
  );

  assert.equal(canChoosePilotRole('colaborador'), true);
  assert.equal(canChoosePilotRole('administrador'), true);
  assert.equal(canChoosePilotRole('ti'), false);
  assert.equal(canChoosePilotRole('auditor'), true);
  assert.equal(canChoosePilotRole('capital_humano'), true);
});

test('normaliza nombre y campos opcionales', () => {
  const result = validateCollaboratorForm({
    name: '  Colaboradora de prueba  ',
    email: '  usuario@example.test  ',
    position: '   ',
    area: '  Sistemas  ',
    role: 'auditor',
  });

  assert.deepEqual(result, {
    name: 'Colaboradora de prueba',
    email: 'usuario@example.test',
    position: null,
    area: 'Sistemas',
    role: 'auditor',
  });
});

test('rechaza nombre, correo y rol inválidos', () => {
  assert.throws(
    () => validateCollaboratorForm({ ...validForm, name: ' ' }),
    /nombre/,
  );

  assert.throws(
    () => validateCollaboratorForm({
      ...validForm,
      name: 'A'.repeat(161),
    }),
    /nombre/,
  );

  assert.throws(
    () => validateCollaboratorForm({
      ...validForm,
      email: 'correo-invalido',
    }),
    /correo/,
  );

  assert.throws(
    () => validateCollaboratorForm({
      ...validForm,
      role: 'superusuario',
    }),
    /rol/,
  );
});

test('valida altas de colaboradores y normaliza el número de empleado', () => {
  const result = validateCreateCollaboratorForm({
    ...validForm,
    employeeNumber: '  falcon001  ',
    temporaryPassword: 'Temporal-segura-123',
  });

  assert.equal(result.employeeNumber, 'FALCON001');
  assert.equal(result.temporaryPassword, 'Temporal-segura-123');
  assert.equal(result.role, 'colaborador');
});

test('rechaza contraseñas temporales fuera de los límites', () => {
  for (const password of [
    'corta',
    'X'.repeat(129),
  ]) {
    assert.throws(
      () => validateCreateCollaboratorForm({
        ...validForm,
        employeeNumber: 'FALCON001',
        temporaryPassword: password,
      }),
      /contraseña temporal/,
    );
  }
});

test('las altas aceptan roles canónicos y rechazan roles inexistentes', () => {
  for (const role of ['ti', 'superusuario']) {
    assert.throws(
      () => validateCreateCollaboratorForm({
        ...validForm,
        employeeNumber: 'FALCON001',
        temporaryPassword: 'Temporal-segura-123',
        role,
      }),
      /rol/,
    );
  }

  for (const role of ['colaborador', 'administrador', 'auditor', 'director', 'editor_noticias']) {
    const result = validateCreateCollaboratorForm({
      ...validForm,
      employeeNumber: 'FALCON001',
      temporaryPassword: 'Temporal-segura-123',
      role,
    });

    assert.equal(result.role, role);
  }
});
test('valida identificadores de colaboradores', () => {
  assert.equal(isValidCollaboratorId(1), true);
  assert.equal(isValidCollaboratorId(100), true);
  assert.equal(isValidCollaboratorId(0), false);
  assert.equal(isValidCollaboratorId(-1), false);
  assert.equal(isValidCollaboratorId(1.5), false);
  assert.equal(isValidCollaboratorId(Number.MAX_SAFE_INTEGER + 1), false);
});

test('conserva un rol heredado al editar una cuenta existente', () => {
  const result = validateCollaboratorForm({
    ...validForm,
    role: 'editor_noticias',
  });

  assert.equal(result.role, 'editor_noticias');
  assert.equal(canChoosePilotRole(result.role), true);
});

import { afterEach } from 'node:test';
import {
  fetchAdminCollaborators,
  createAdminCollaborator,
  updateAdminCollaborator,
  deactivateAdminCollaborator,
  reactivateAdminCollaborator,
} from '../src/api/client';

const previousFetch = globalThis.fetch;
const previousApiUrl = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  globalThis.fetch = previousFetch;

  if (previousApiUrl === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = previousApiUrl;
  }
});

const setupAdminApi = (): void => {
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';
};

const collaboratorFixture = {
  id: 25,
  employeeNumber: 'FALCON025',
  name: 'Colaborador sintético',
  email: 'usuario@example.test',
  position: 'Analista',
  area: 'TI',
  active: true,
  userActive: true,
  role: 'colaborador',
  updatedAt: '2026-11-26T12:00:00Z',
};

const adminResponse = (
  body: unknown,
  status = 200,
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

test('consulta colaboradores paginados con token', async () => {
  setupAdminApi();

  let url = '';
  let authorization = '';

  globalThis.fetch = async (input, init) => {
    url = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';

    return adminResponse({
      status: 'ok',
      items: [collaboratorFixture],
      total: 21,
      page: 2,
      pageSize: 10,
    });
  };

  const result = await fetchAdminCollaborators('token-admin', 2, 10);

  assert.equal(
    url,
    'http://192.168.1.20:3000/admin/collaborators?page=2&pageSize=10',
  );
  assert.equal(authorization, 'Bearer token-admin');
  assert.equal(result.total, 21);
  assert.deepEqual(result.items, [collaboratorFixture]);
});

test('crea colaborador con POST y datos validados', async () => {
  setupAdminApi();

  let method = '';
  let url = '';
  let authorization = '';
  let payload: Record<string, unknown> = {};

  globalThis.fetch = async (input, init) => {
    method = init?.method ?? '';
    url = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    payload = JSON.parse(String(init?.body));

    return adminResponse({
      status: 'ok',
      collaborator: collaboratorFixture,
    }, 201);
  };

  const result = await createAdminCollaborator('token-admin', {
    ...validForm,
    employeeNumber: ' falcon025 ',
    temporaryPassword: 'Temporal-segura-123',
  });

  assert.equal(method, 'POST');
  assert.equal(
    url,
    'http://192.168.1.20:3000/admin/collaborators',
  );
  assert.equal(authorization, 'Bearer token-admin');
  assert.equal(payload.employeeNumber, 'FALCON025');
  assert.equal(payload.role, 'colaborador');
  assert.equal(payload.temporaryPassword, 'Temporal-segura-123');
  assert.deepEqual(result, collaboratorFixture);
});

test('edita colaborador mediante PUT sin modificar número de empleado', async () => {
  setupAdminApi();

  let method = '';
  let url = '';
  let payload: Record<string, unknown> = {};

  globalThis.fetch = async (input, init) => {
    method = init?.method ?? '';
    url = String(input);
    payload = JSON.parse(String(init?.body));

    return adminResponse({
      status: 'ok',
      collaborator: collaboratorFixture,
    });
  };

  await updateAdminCollaborator('token-admin', 25, {
    ...validForm,
    name: 'Nombre actualizado',
    role: 'auditor',
  });

  assert.equal(method, 'PUT');
  assert.equal(
    url,
    'http://192.168.1.20:3000/admin/collaborators/25',
  );
  assert.equal(payload.name, 'Nombre actualizado');
  assert.equal(payload.role, 'auditor');
  assert.equal('employeeNumber' in payload, false);
  assert.equal('temporaryPassword' in payload, false);
});

test('desactiva y reactiva colaboradores mediante PATCH', async () => {
  setupAdminApi();

  const requests: Array<{ method: string; url: string }> = [];

  globalThis.fetch = async (input, init) => {
    requests.push({
      method: init?.method ?? '',
      url: String(input),
    });

    return adminResponse({
      status: 'ok',
      collaborator: collaboratorFixture,
    });
  };

  await deactivateAdminCollaborator('token-admin', 25);
  await reactivateAdminCollaborator('token-admin', 25);

  assert.deepEqual(requests, [
    {
      method: 'PATCH',
      url: 'http://192.168.1.20:3000/admin/collaborators/25/deactivate',
    },
    {
      method: 'PATCH',
      url: 'http://192.168.1.20:3000/admin/collaborators/25/reactivate',
    },
  ]);
});

test('bloquea datos inválidos antes de enviar solicitudes', async () => {
  setupAdminApi();

  let calls = 0;

  globalThis.fetch = async () => {
    calls += 1;
    throw new Error('No debe enviarse la solicitud.');
  };

  await assert.rejects(
    fetchAdminCollaborators('token', 0, 10),
    /Paginación/,
  );

  await assert.rejects(
    updateAdminCollaborator('token', -1, validForm),
    /Identificador/,
  );

  await assert.rejects(
    deactivateAdminCollaborator('token', 0),
    /Identificador/,
  );

  await assert.rejects(
    createAdminCollaborator('token', {
      ...validForm,
      role: 'ti',
      employeeNumber: 'FALCON025',
      temporaryPassword: 'Temporal-segura-123',
    }),
    /rol/,
  );

  assert.equal(calls, 0);
});

test('distingue errores administrativos HTTP', async () => {
  setupAdminApi();

  const scenarios = [
    [400, /datos enviados/],
    [401, /sesión ha expirado/],
    [403, /permisos/],
    [404, /no encontrado/],
    [409, /conflicto/],
  ] as const;

  for (const [status, expectedMessage] of scenarios) {
    globalThis.fetch = async () =>
      adminResponse({ status: 'error' }, status);

    await assert.rejects(
      fetchAdminCollaborators('token-admin'),
      expectedMessage,
    );
  }

  globalThis.fetch = async () =>
    adminResponse({ status: 'ok', items: [], total: 'incorrecto' });

  await assert.rejects(
    fetchAdminCollaborators('token-admin'),
    /Respuesta de Administración inválida/,
  );
});
