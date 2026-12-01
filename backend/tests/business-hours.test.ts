import assert from 'node:assert/strict';
import test from 'node:test';
import { businessHours, parseBusinessHolidays } from '../src/services/business-hours';

const calculate = (start: string, now: string, holidays = new Set<string>()) => businessHours(new Date(start), new Date(now), holidays);

test('72 horas hábiles desde el lunes 09:00 hasta el cierre del octavo día laborable', () => {
  const result = calculate('2026-11-30T15:00:00Z', '2026-11-30T18:00:00Z');
  assert.equal(result.elapsedHours, 3);
  assert.equal(result.remainingHours, 69);
  assert.equal(result.dueAt, '2026-12-10T00:00:00.000Z');
  assert.equal(result.overdue, false);
  assert.equal(calculate('2026-11-30T15:00:00Z', result.dueAt).overdue, false);
  const late = calculate('2026-11-30T15:00:00Z', '2026-12-10T00:00:01Z');
  assert.equal(late.overdue, true);
  assert.equal(late.elapsedHours, 72);
  assert.equal(late.remainingHours, 0);
});

test('horario, viernes, fin de semana, cambio de mes y año', () => {
  const cases = [
    ['2026-11-30T23:30:00Z', '2026-12-01T15:30:00Z', 1],
    ['2026-12-04T23:00:00Z', '2026-12-07T16:00:00Z', 2],
    ['2026-12-05T18:00:00Z', '2026-12-07T16:00:00Z', 1],
    ['2026-12-06T18:00:00Z', '2026-12-07T16:00:00Z', 1],
    ['2026-11-30T13:00:00Z', '2026-11-30T16:00:00Z', 1],
    ['2026-12-01T00:00:00Z', '2026-12-01T16:00:00Z', 1],
    ['2026-12-31T23:00:00Z', '2027-01-01T16:00:00Z', 2],
  ] as const;
  for (const [start, now, hours] of cases) assert.equal(calculate(start, now).elapsedHours, hours, start);
});

test('festivo configurado retrasa vencimiento; configuración inválida se rechaza', () => {
  const holidays = parseBusinessHolidays('2026-12-01');
  const result = calculate('2026-11-30T15:00:00Z', '2026-12-01T20:00:00Z', holidays);
  assert.equal(result.elapsedHours, 9);
  assert.equal(result.dueAt, '2026-12-11T00:00:00.000Z');
  assert.throws(() => parseBusinessHolidays('2026-02-30'));
});

test('respeta la zona histórica y las fechas futuras no generan horas negativas', () => {
  assert.equal(calculate('2021-07-05T14:00:00Z', '2021-07-05T22:00:00Z').elapsedHours, 8);
  const future = calculate('2026-11-30T15:00:00Z', '2026-11-29T15:00:00Z');
  assert.equal(future.elapsedHours, 0);
  assert.equal(future.remainingHours, 72);
});
