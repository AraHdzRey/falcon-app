import { pullSyncChanges } from '../api/client';
import { applyOnlineSnapshot, clearWebDashboard } from '../storage/database.web';

export const runSynchronization = async (token: string, userId: number, isCurrent: () => boolean) => {
  try {
    if (!isCurrent()) throw new Error('Sesión no disponible');
    const snapshot = await pullSyncChanges(token, 0);
    if (!isCurrent()) throw new Error('Sesión no disponible');
    await applyOnlineSnapshot(userId, snapshot);
    return { uploaded: 0, serverVersion: snapshot.serverVersion };
  } catch (error) {
    if (isCurrent()) clearWebDashboard(userId);
    throw error;
  }
};
