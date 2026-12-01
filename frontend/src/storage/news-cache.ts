export interface NewsCacheWriter {
  runAsync(sql: string, id: string): Promise<unknown>;
}

export async function removeRetiredNews(writer: NewsCacheWriter, ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    await writer.runAsync('DELETE FROM news_cache WHERE id = ?', id);
  }
}
