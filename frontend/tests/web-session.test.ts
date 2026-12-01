import assert from 'node:assert/strict';
import test from 'node:test';
import { clearSecureSession, isStoredSessionUsable, loadSecureSession, saveSecureSession } from '../src/storage/session.web';

test('sesión web permanece únicamente en memoria y se limpia al salir', async () => {
  await clearSecureSession();
  assert.equal((await loadSecureSession()).session, null);
  await saveSecureSession({ token: 'synthetic', expiresIn: 60, user: { id: 1, collaboratorId: 1, employeeNumber: 'SYN01', name: 'Demo', role: 'administrador' } });
  assert.equal((await loadSecureSession()).session?.user.id, 1);
  assert.equal(isStoredSessionUsable(1, 2), false);
  await clearSecureSession();
  assert.equal((await loadSecureSession()).session, null);
});
