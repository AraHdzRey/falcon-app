import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_COMPLAINT_CATEGORIES, selectableComplaintCategories } from '../src/features/complaints/model';

test('solo se ofrecen las cinco categorías nuevas confirmadas por la API', () => {
  const old = { code: 'PROCESOS', name: 'Procesos' };
  assert.equal(selectableComplaintCategories([old]).length, 0);
  assert.deepEqual(selectableComplaintCategories([old, ...DEFAULT_COMPLAINT_CATEGORIES].reverse()), DEFAULT_COMPLAINT_CATEGORIES);
  assert.deepEqual(selectableComplaintCategories([old, DEFAULT_COMPLAINT_CATEGORIES[0]!]), [DEFAULT_COMPLAINT_CATEGORIES[0]]);
  assert.equal(new Set(DEFAULT_COMPLAINT_CATEGORIES.map((item) => item.code)).size, 5);
});
