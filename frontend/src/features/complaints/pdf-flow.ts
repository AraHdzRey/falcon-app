export const PDF_CACHE_PREFIX = 'falcon-complaint-';
export const PDF_RETENTION_MS = 5 * 60 * 1000;

export interface PdfFlowAdapter {
  cacheDirectory: string;
  randomId(): string;
  download(url: string, uri: string, token: string): Promise<{ status: number; headers: Record<string, string> }>;
  share(uri: string): Promise<void>;
  remove(uri: string): Promise<void>;
  schedule(cleanup: () => void, delay: number): void;
}

export async function downloadAndSharePdf(adapter: PdfFlowAdapter, url: string, token: string): Promise<void> {
  const uri = `${adapter.cacheDirectory}${PDF_CACHE_PREFIX}${adapter.randomId()}.pdf`;
  let handedOff = false;
  try {
    const result = await adapter.download(url, uri, token);
    if (result.status === 401) throw new Error('La sesión expiró. Inicia sesión de nuevo.');
    if (result.status === 403) throw new Error('No tienes permiso para descargar este PDF.');
    if (result.status < 200 || result.status >= 300) throw new Error('No se pudo descargar el PDF.');
    const contentType = Object.entries(result.headers).find(([key]) => key.toLowerCase() === 'content-type')?.[1];
    if (!contentType?.toLowerCase().startsWith('application/pdf')) throw new Error('La respuesta no es un PDF válido.');
    await adapter.share(uri);
    handedOff = true;
  } finally {
    if (handedOff) {
      // Android can return before the receiving app has opened the URI.
      adapter.schedule(() => { void adapter.remove(uri).catch(() => undefined); }, PDF_RETENTION_MS);
    } else {
      await adapter.remove(uri).catch(() => undefined);
    }
  }
}
