import assert from 'node:assert/strict';
import test from 'node:test';
import { corporateEmailDomains, publicCorporateEmail } from '../src/config/directory-privacy';

test('correo público exige dominio corporativo explícito y exacto', () => {
  const domains = corporateEmailDomains('example.test, Other.Example');
  assert.equal(publicCorporateEmail('a@example.test', domains), 'a@example.test');
  assert.equal(publicCorporateEmail('a@EXAMPLE.TEST', domains), 'a@EXAMPLE.TEST');
  assert.equal(publicCorporateEmail('a@personal.test', domains), null);
  assert.equal(publicCorporateEmail('a@evil-example.test', domains), null);
  assert.equal(publicCorporateEmail('a@example.test@evil.test', domains), null);
  assert.equal(publicCorporateEmail('a@example.test', corporateEmailDomains('')), null);
  assert.equal(publicCorporateEmail('a@example.test', corporateEmailDomains('example.test,invalid domain')), null);
});
