import type { FalconConfig } from '../config/env';

const MUTABLE_DATABASES = new Set(['falcon_db', 'falcon_test']);

export const assertMutableDatabase = (config: FalconConfig): void => {
  if (config.nodeEnv === 'production') {
    throw new Error('Operación destructiva prohibida con NODE_ENV=production');
  }
  if (!MUTABLE_DATABASES.has(config.databaseUrl.database)) {
    throw new Error(
      `Base no autorizada para seed/reset: ${config.databaseUrl.database}`,
    );
  }
};

export const assertTestDatabase = (config: FalconConfig): void => {
  if (config.nodeEnv !== 'test' || config.databaseUrl.database !== 'falcon_test') {
    throw new Error(
      'La prueba de integración exige NODE_ENV=test y DB_NAME=falcon_test',
    );
  }
};

/** Permite únicamente pruebas de seed en una BD temporal local explícitamente autorizada. */
export const assertSeedTarget = (config: FalconConfig): void => {
  if (process.env.FALCON_SEED_VALIDATION === 'AUTHORIZED') {
    const expected = process.env.FALCON_SEED_VALIDATION_DATABASE ?? '';
    if (config.nodeEnv !== 'test' || config.databaseUrl.host !== '127.0.0.1' ||
        config.databaseUrl.port !== 5432 || config.databaseUrl.database !== expected ||
        !/^falcon_seed_validation_[a-f0-9]{16}$/.test(expected)) {
      throw new Error('Destino temporal de seed no autorizado');
    }
    return;
  }
  assertMutableDatabase(config);
};
