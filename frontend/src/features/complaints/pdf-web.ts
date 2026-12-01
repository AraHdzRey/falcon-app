export async function downloadWebPdf(url: string, token: string): Promise<void> {
  let response: Response;
  try { response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } }); }
  catch { throw new Error('No se pudo conectar con el servidor para descargar el PDF.'); }
  if (response.status === 401) throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
  if (response.status === 403) throw new Error('No tienes permiso para descargar este reporte.');
  if (!response.ok) throw new Error('No se pudo descargar el reporte.');
  if (!response.headers.get('content-type')?.toLowerCase().startsWith('application/pdf')) throw new Error('El servidor no devolvió un PDF válido.');
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'falcon-reporte.pdf';
    document.body.appendChild(link);
    try { link.click(); } finally { link.remove(); }
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  }
}
