import type { FalconSession } from '../api/client';

export interface StoredSession extends FalconSession { expiresAt: number }
let current: StoredSession | null = null;

export const isStoredSessionUsable = (expiresAt: number, now = Date.now()): boolean =>
  Number.isFinite(expiresAt) && expiresAt > now;

export const saveSecureSession = async (session: FalconSession): Promise<StoredSession> => {
  current = { ...session, expiresAt: Date.now() + session.expiresIn * 1000 };
  return current;
};

export const loadSecureSession = async (): Promise<{ session: StoredSession | null; expired: boolean }> => {
  if (!current) return { session: null, expired: false };
  if (!isStoredSessionUsable(current.expiresAt)) { current = null; return { session: null, expired: true }; }
  return { session: current, expired: false };
};

export const clearSecureSession = async (): Promise<void> => { current = null; };
