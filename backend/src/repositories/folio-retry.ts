export const isFolioCollision = (error: unknown): boolean =>
  typeof error === 'object' && error !== null &&
  'code' in error && error.code === '23505' &&
  'constraint' in error && error.constraint === 'quejas_folio_key';

export async function retryFolioCollision<T>(action: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await action();
    } catch (error) {
      if (!isFolioCollision(error) || attempt >= 2) throw error;
    }
  }
}
