import assert from 'node:assert/strict';
import test from 'node:test';
import { seedAuditEvents, seedCollaborators, seedComplaintCategories005, seedComplaints, seedComplaintSeverities, seedComplaintStatuses, seedComplaintTypes, seedNews, seedRoles } from '../src/database/seed-data';
import { assertSeedTarget } from '../src/database/safety';
import type { FalconConfig } from '../src/config/env';

test('fixtures sintéticos tienen identidades únicas y referencias coherentes', () => {
  assert.equal(seedCollaborators.length, 20);
  assert.equal(seedComplaints.length, 20);
  assert.equal(seedNews.length, 10);
  assert.equal(seedAuditEvents.length, 15);
  assert.equal(new Set(seedCollaborators.map((item) => item.employeeNumber)).size, 20);
  assert.ok(seedCollaborators.every((item) => item.email.endsWith('@example.test')));
  assert.ok(seedCollaborators.every((item) => seedRoles.some(([role]) => role === item.role)));
  const originalRoles = ['administrador', 'colaborador', 'capital_humano', 'responsable_quejas', 'editor_noticias', 'auditor'];
  assert.ok(seedCollaborators.every((item, index) => item.role === originalRoles[index % originalRoles.length]));
  assert.equal(seedCollaborators.find((item) => item.employeeNumber === 'TI001')?.role, 'administrador');
  assert.equal(seedCollaborators.find((item) => item.employeeNumber === 'TI005')?.role, 'editor_noticias');
  assert.equal(new Set(seedComplaints.map((item) => item.folio)).size, 20);
  for (const records of [seedComplaints, seedNews, seedAuditEvents]) {
    assert.equal(new Set(records.map((item) => item.id)).size, records.length);
  }
  assert.ok(seedComplaints.every((item) => !item.anonymous && seedCollaborators.some((user) => user.employeeNumber === item.employeeNumber)));
  assert.ok(seedComplaints.every((item) => seedComplaintCategories005.some((code) => code === item.category)));
  assert.equal(new Set(seedComplaints.map((item) => item.category)).size, 5);
  assert.ok(seedComplaints.every((item) => seedComplaintStatuses.some(([code]) => code === item.status)));
  assert.ok(seedComplaints.every((item) => seedComplaintTypes.includes(item.type) && seedComplaintSeverities.includes(item.reportedSeverity)));
  assert.equal(seedNews.filter((item) => item.active).length, 8);
  assert.equal(seedNews.filter((item) => !item.active).length, 2);
  assert.ok(seedNews.every((item) => item.imageUrl.startsWith('https://images.unsplash.com/') && seedCollaborators.some((user) => user.employeeNumber === item.authorEmployeeNumber && ['administrador', 'editor_noticias'].includes(user.role))));
  assert.ok(seedAuditEvents.every((item) => seedCollaborators.some((user) => user.employeeNumber === item.actorEmployeeNumber)));
});

test('seed temporal exige autorización, identidad y nombre local estrictos', () => {
  const prevFlag = process.env.FALCON_SEED_VALIDATION;
  const prevName = process.env.FALCON_SEED_VALIDATION_DATABASE;
  const name = 'falcon_seed_validation_0123456789abcdef';
  const config: FalconConfig = { nodeEnv: 'test', host: '127.0.0.1', port: 3000,
    databaseUrl: { host: '127.0.0.1', port: 5432, database: name, user: 'postgres', password: 'synthetic' },
    jwtSecret: 'x'.repeat(64), corsOrigins: [] };
  try {
    delete process.env.FALCON_SEED_VALIDATION;
    assert.throws(() => assertSeedTarget(config));
    process.env.FALCON_SEED_VALIDATION = 'AUTHORIZED';
    process.env.FALCON_SEED_VALIDATION_DATABASE = name;
    assert.doesNotThrow(() => assertSeedTarget(config));
    for (const database of ['falcon_db', 'falcon_test', 'otra', 'falcon_seed_validation_0123456789abcdeg']) {
      assert.throws(() => assertSeedTarget({ ...config, databaseUrl: { ...config.databaseUrl, database } }));
    }
    assert.throws(() => assertSeedTarget({ ...config, databaseUrl: { ...config.databaseUrl, host: 'localhost' } }));
    assert.throws(() => assertSeedTarget({ ...config, nodeEnv: 'production' }));
  } finally {
    if (prevFlag === undefined) delete process.env.FALCON_SEED_VALIDATION; else process.env.FALCON_SEED_VALIDATION = prevFlag;
    if (prevName === undefined) delete process.env.FALCON_SEED_VALIDATION_DATABASE; else process.env.FALCON_SEED_VALIDATION_DATABASE = prevName;
  }
});
