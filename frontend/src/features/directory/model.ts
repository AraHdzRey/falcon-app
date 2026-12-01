import type { DirectoryEntry } from '../../sync/types';

/** Contrato público de directorio y sincronización. */
export type DirectoryApiEntry = DirectoryEntry;

/** Modelo visual adaptado a las pantallas originales de Ara. */
export interface Colaborador {
  id: number;
  nombre: string;
  puesto: string;
  area: string;
  correo: string;
  iniciales: string;
}

const initials = (name: string): string =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase();

export const adaptDirectory = (
  entries: readonly DirectoryEntry[],
): Colaborador[] =>
  entries.map((entry) => ({
    id: entry.id,
    nombre: entry.name,
    puesto: entry.position ?? 'No disponible',
    area: entry.area ?? 'No disponible',
    correo: entry.email ?? 'No disponible',
    iniciales: initials(entry.name),
  }));

/** Valida y copia sólo campos permitidos; nunca propaga datos extra del servidor. */
export const projectDirectory = (values: unknown[]): DirectoryEntry[] => {
  const ids = new Set<number>();
  return values.map((value) => {
    if (typeof value !== 'object' || value === null) throw new Error('Directorio inválido');
    const item = value as Record<string, unknown>;
    if (!Number.isSafeInteger(item.id) || (item.id as number) <= 0 ||
        typeof item.name !== 'string' ||
        !['email', 'position', 'area'].every((key) => item[key] === null || typeof item[key] === 'string') ||
        ids.has(item.id as number)) throw new Error('Directorio inválido');
    ids.add(item.id as number);
    return { id: item.id as number, name: item.name, email: item.email as string | null,
      position: item.position as string | null, area: item.area as string | null };
  });
};
