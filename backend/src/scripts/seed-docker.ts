import { createPool } from '../config/database';
import { loadConfig } from '../config/env';
import { hashPassword } from '../services/password.service';
import { insertSyntheticDemo } from '../database/demo-fixtures';

const run = async () => {
  const config = loadConfig();
  if (process.env.FALCON_DOCKER_SEED !== 'YES' || config.nodeEnv !== 'development' ||
      config.databaseUrl.host !== 'db' || config.databaseUrl.database !== 'falcon_docker_demo') {
    throw new Error('Seed permitido únicamente en la base Docker de demostración autorizada');
  }
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12 || password.length > 128) throw new Error('DEMO_PASSWORD debe contener entre 12 y 128 caracteres');
  const hash = await hashPassword(password);
  const pool = createPool(config);
  const client = await pool.connect();
  try {
    const identity = await client.query<{ name: string }>('SELECT current_database() AS name');
    if (identity.rows[0]?.name !== 'falcon_docker_demo') throw new Error('Base conectada no autorizada');
    await client.query('BEGIN');
    await client.query('LOCK TABLE colaboradores, usuarios, noticias, quejas, auditoria_eventos IN ACCESS EXCLUSIVE MODE');
    await insertSyntheticDemo(client, hash);
    await client.query('COMMIT');
    console.log('Datos sintéticos creados en falcon_docker_demo');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); await pool.end(); }
};

void run().catch(() => { console.error('No se pudo crear el seed sintético; revisa el destino y el estado de la base'); process.exitCode = 1; });
