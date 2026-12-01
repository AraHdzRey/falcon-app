import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptDirectory, projectDirectory } from '../src/features/directory/model';

test('adapta exclusivamente campos públicos para la vista', () => {
  const result = adaptDirectory([{ id: 7, name: 'Persona Ejemplo', email: 'p@empresa.test', position: 'Desarrollo', area: 'TI' }]);
  assert.deepEqual(result, [{ id: 7, nombre: 'Persona Ejemplo', puesto: 'Desarrollo', area: 'TI', correo: 'p@empresa.test', iniciales: 'PE' }]);
});

test('elimina información restringida y rechaza duplicados o datos incompletos', () => {
  const item = { id: 5, name: 'Ana Sol', email: null, position: null, area: null, employeeId: 'secreto', role: 'administrador', userActive: true };
  const result = projectDirectory([item]);
  assert.deepEqual(result, [{ id: 5, name: 'Ana Sol', email: null, position: null, area: null }]);
  assert.doesNotMatch(JSON.stringify(result), /secreto|administrador|userActive/);
  assert.throws(() => projectDirectory([item, item]), /Directorio inválido/);
  assert.throws(() => projectDirectory([{ id: 1, name: 'No completo' }]), /Directorio inválido/);
});
