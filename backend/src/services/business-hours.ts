const ZONE = 'America/Mexico_City';
const HOUR = 3_600_000;
const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

type Day = { year: number; month: number; day: number };
const parts = (date: Date) => Object.fromEntries(format.formatToParts(date).map((part) => [part.type, Number(part.value)]));
const localDay = (date: Date): Day => {
  const p = parts(date);
  return { year: p.year!, month: p.month!, day: p.day! };
};
const addDay = (day: Day): Day => {
  const d = new Date(Date.UTC(day.year, day.month - 1, day.day + 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};
const dayKey = (d: Day) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
const boundary = (d: Day, hour: number): number => {
  const target = Date.UTC(d.year, d.month - 1, d.day, hour);
  let value = target;
  for (let i = 0; i < 4; i += 1) {
    const p = parts(new Date(value));
    const actual = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
    const correction = target - actual;
    value += correction;
    if (correction === 0) return value;
  }
  throw new Error('No se pudo calcular la hora laboral local');
};
const businessDay = (d: Day, holidays: ReadonlySet<string>): boolean => {
  const weekday = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays.has(dayKey(d));
};

export function parseBusinessHolidays(value: string | undefined): Set<string> {
  const result = new Set<string>();
  for (const date of (value ?? '').split(',').map((v) => v.trim()).filter(Boolean)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
        new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error('FALCON_BUSINESS_HOLIDAYS debe contener fechas válidas YYYY-MM-DD');
    result.add(date);
  }
  return result;
}

export function businessHours(created: Date, now: Date, holidays: ReadonlySet<string> = new Set()) {
  if (!Number.isFinite(created.getTime()) || !Number.isFinite(now.getTime())) throw new Error('Fecha inválida');
  let day = localDay(created);
  let remaining = 72 * HOUR;
  let elapsed = 0;
  let dueAt: number | undefined;
  const end = Math.max(created.getTime(), now.getTime());
  for (let i = 0; i < 100000; i += 1) {
    const start = boundary(day, 9);
    if (businessDay(day, holidays)) {
      const finish = boundary(day, 18);
      const begin = Math.max(start, created.getTime());
      if (begin < finish) {
        const available = finish - begin;
        elapsed += Math.max(0, Math.min(finish, end) - begin);
        if (dueAt === undefined) {
          if (remaining <= available) dueAt = begin + remaining;
          else remaining -= available;
        }
      }
    }
    if (dueAt !== undefined && start > end) return {
      elapsedHours: elapsed / HOUR, remainingHours: Math.max(0, 72 - elapsed / HOUR),
      dueAt: new Date(dueAt).toISOString(), overdue: now.getTime() > dueAt,
    };
    day = addDay(day);
  }
  throw new Error('Intervalo de fechas demasiado grande');
}
