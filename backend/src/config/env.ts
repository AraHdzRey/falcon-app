import dotenv from 'dotenv';

export interface FalconConfig {
  nodeEnv: 'development' | 'test' | 'production';
  host: string;
  port: number;
  databaseUrl: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    ssl?: { rejectUnauthorized: true };
  };
  jwtSecret: string;
  corsOrigins: string[];
}

const requireValue = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value || value === 'CHANGE_ME') {
    throw new Error(`La variable ${name} no está configurada`);
  }
  return value;
};

const parsePort = (name: string, fallback: number): number => {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`La variable ${name} no contiene un puerto válido`);
  }
  return value;
};

export const loadConfig = (): FalconConfig => {
  dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env' });

  const nodeEnv = process.env.NODE_ENV?.trim() || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV debe ser development, test o production');
  }

  const host = process.env.HOST?.trim() || '0.0.0.0';
  if (host !== '0.0.0.0' && host !== '127.0.0.1') {
    throw new Error('HOST debe ser 0.0.0.0 o 127.0.0.1');
  }

  const jwtSecret = requireValue('JWT_SECRET');
  if (jwtSecret.length < 64) {
    throw new Error('JWT_SECRET debe contener al menos 64 caracteres');
  }

  let databaseUrl: FalconConfig['databaseUrl'];
  const rawUrl = process.env.DATABASE_URL?.trim();
  const sslMode = process.env.DB_SSL_MODE?.trim() || 'disable';
  if (!['disable', 'verify-full'].includes(sslMode)) throw new Error('DB_SSL_MODE debe ser disable o verify-full');
  if (rawUrl) {
    let parsed: URL;
    try { parsed = new URL(rawUrl); } catch { throw new Error('DATABASE_URL inválida'); }
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !parsed.hostname || !parsed.username || !parsed.password || !parsed.pathname.slice(1) || parsed.search || parsed.hash) {
      throw new Error('DATABASE_URL debe ser una URL PostgreSQL completa sin parámetros');
    }
    const port = parsed.port ? Number(parsed.port) : 5432;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DATABASE_URL contiene un puerto inválido');
    try {
      databaseUrl = { host: parsed.hostname, port, database: decodeURIComponent(parsed.pathname.slice(1)),
        user: decodeURIComponent(parsed.username), password: decodeURIComponent(parsed.password) };
    } catch { throw new Error('DATABASE_URL contiene codificación inválida'); }
  } else {
    databaseUrl = { host: process.env.DB_HOST?.trim() || '127.0.0.1', port: parsePort('DB_PORT', 5432),
      database: process.env.DB_NAME?.trim() || 'falcon_db', user: process.env.DB_USER?.trim() || 'postgres', password: requireValue('DB_PASSWORD') };
  }
  if (sslMode === 'verify-full') databaseUrl.ssl = { rejectUnauthorized: true };

  return {
    nodeEnv: nodeEnv as FalconConfig['nodeEnv'],
    host,
    port: parsePort('PORT', 3000),
    databaseUrl,
    jwtSecret,
    corsOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
};
