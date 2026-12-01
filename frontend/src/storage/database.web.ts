import type { FalconUser } from '../api/client';
import { projectDirectory } from '../features/directory/model';
import type { LocalDashboard, NewsItem, SyncSnapshot } from '../sync/types';
import { assertSnapshotOwner, databaseNameForUser } from './account-scope';

const views = new Map<number, LocalDashboard>();
const empty = (): LocalDashboard => ({ profile: null, directory: [], news: [], pendingCount: 0, conflictCount: 0, lastSync: null });

export const initializeDatabase = async (userId: number): Promise<void> => { databaseNameForUser(userId); views.set(userId, empty()); };
export const cacheProfile = async (userId: number, profile: FalconUser, _expiresAt: number): Promise<void> => {
  assertSnapshotOwner(userId, profile.id);
  views.set(userId, { ...(views.get(userId) ?? empty()), profile });
};
export const loadLocalDashboard = async (userId: number): Promise<LocalDashboard> => {
  databaseNameForUser(userId);
  return views.get(userId) ?? empty();
};
export const applyOnlineSnapshot = async (userId: number, snapshot: SyncSnapshot): Promise<void> => {
  assertSnapshotOwner(userId, snapshot.profile.id);
  const removed = new Set(snapshot.removedNewsIds ?? []);
  views.set(userId, { profile: snapshot.profile, directory: projectDirectory(snapshot.directory), news: snapshot.news.filter((item) => !removed.has(item.id)), pendingCount: 0, conflictCount: 0, lastSync: new Date().toISOString() });
};
export const clearWebDashboard = (userId: number): void => { views.delete(userId); };
export const removeCachedNews = async (userId: number, newsId: string): Promise<void> => {
  const view = views.get(userId);
  if (view) views.set(userId, { ...view, news: view.news.filter((item) => item.id !== newsId) });
};
export const queueDemoNews = async (_userId: number, _title: string, _body: string): Promise<NewsItem> => {
  throw new Error('La publicación Web requiere conexión a la API.');
};
