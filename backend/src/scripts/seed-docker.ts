import { randomUUID } from 'node:crypto';
import { createPool } from '../config/database';
import { loadConfig } from '../config/env';
import { hashPassword } from '../services/password.service';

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
    const existing = await client.query<{ occupied: boolean }>(`SELECT EXISTS(SELECT 1 FROM colaboradores) OR EXISTS(SELECT 1 FROM usuarios)
      OR EXISTS(SELECT 1 FROM noticias) OR EXISTS(SELECT 1 FROM quejas) OR EXISTS(SELECT 1 FROM auditoria_eventos) AS occupied`);
    if (existing.rows[0]?.occupied !== false) throw new Error('La base contiene datos; seed cancelado sin cambios');
    const person = await client.query<{ id: string }>("INSERT INTO colaboradores(numero_empleado,nombre,area) VALUES ('TI001','Administrador demo','Demostración') RETURNING id");
    const user = await client.query<{ id: string }>('INSERT INTO usuarios(colaborador_id,password_hash) VALUES ($1,$2) RETURNING id', [person.rows[0]?.id, hash]);
    await client.query("INSERT INTO usuario_roles(usuario_id,rol_id,es_principal) SELECT $1,id,TRUE FROM roles WHERE codigo='administrador'", [user.rows[0]?.id]);
    const version = await client.query<{ version: string }>('UPDATE sync_state SET version=version+1 WHERE id=1 RETURNING version::text');
    await client.query("INSERT INTO noticias(id,titulo,contenido,version,creado_por) VALUES ($1,'Noticia de demostración','Contenido sintético de ejemplo',$2,$3)", [randomUUID(), version.rows[0]?.version, user.rows[0]?.id]);
    await client.query(`INSERT INTO quejas(id,folio,categoria_id,estado_id,remitente_usuario_id,anonima,tipo,gravedad_reportada,asunto,descripcion)
      SELECT $1,'FLC-DEMO-0001',(SELECT id FROM categorias_queja WHERE codigo='OTRO'),(SELECT id FROM estados_queja WHERE codigo='RECEIVED'),$2,FALSE,'SUGERENCIA','BAJA','Ejemplo sintético','Reporte de demostración'`, [randomUUID(), user.rows[0]?.id]);
    await client.query('COMMIT');
    console.log('Datos sintéticos creados en falcon_docker_demo');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); await pool.end(); }
};

void run().catch(() => { console.error('No se pudo crear el seed sintético; revisa el destino y el estado de la base'); process.exitCode = 1; });
