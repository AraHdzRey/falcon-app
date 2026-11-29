import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { downloadWebPdf } from './pdf-web';
import { downloadAndSharePdf, PDF_CACHE_PREFIX, PDF_RETENTION_MS } from './pdf-flow';

export async function cleanupExpiredComplaintPdfs(): Promise<void> {
  if (Platform.OS === 'web') return;
  const directory = FileSystem.cacheDirectory;
  if (!directory) return;
  const names = await FileSystem.readDirectoryAsync(directory);
  await Promise.all(names.filter((name) => /^falcon-complaint-[a-f0-9-]+\.pdf$/i.test(name)).map(async (name) => {
    const uri = `${directory}${name}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && info.modificationTime && Date.now() - info.modificationTime * 1000 >= PDF_RETENTION_MS) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  }));
}

export async function exportComplaintPdf(url: string, token: string): Promise<void> {
  if (Platform.OS === 'web') return downloadWebPdf(url, token);
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error('No está disponible el almacenamiento temporal.');
  await cleanupExpiredComplaintPdfs().catch(() => undefined);
  await downloadAndSharePdf({
    cacheDirectory: directory,
    randomId: Crypto.randomUUID,
    download: async (remote, uri, bearer) => {
      try {
        return await FileSystem.downloadAsync(remote, uri, {
          headers: { Authorization: `Bearer ${bearer}` },
          sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
        });
      } catch {
        throw new Error('No se pudo conectar con el servidor para descargar el PDF.');
      }
    },
    share: async (uri) => {
      if (!(await Sharing.isAvailableAsync())) throw new Error('No se puede abrir o compartir el PDF en este dispositivo.');
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    },
    remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true }),
    schedule: (cleanup, delay) => { setTimeout(cleanup, delay); },
  }, url, token);
}

export { PDF_CACHE_PREFIX };
