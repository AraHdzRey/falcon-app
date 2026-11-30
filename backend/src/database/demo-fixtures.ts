import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';

export const insertSyntheticDemo = async (client: Pick<PoolClient, 'query'>, hash: string): Promise<void> => {
  const existing = await client.query<{ occupied: boolean }>(`SELECT EXISTS(SELECT 1 FROM colaboradores) OR EXISTS(SELECT 1 FROM usuarios)
    OR EXISTS(SELECT 1 FROM noticias) OR EXISTS(SELECT 1 FROM quejas) OR EXISTS(SELECT 1 FROM auditoria_eventos) AS occupied`);
  if (existing.rows[0]?.occupied !== false) throw new Error('La base contiene datos');
  const person = await client.query<{ id: string }>("INSERT INTO colaboradores(numero_empleado,nombre,area) VALUES ('TI001','Administrador demo','Demostración') RETURNING id");
  const user = await client.query<{ id: string }>('INSERT INTO usuarios(colaborador_id,password_hash) VALUES ($1,$2) RETURNING id', [person.rows[0]?.id, hash]);
  const role = await client.query("INSERT INTO usuario_roles(usuario_id,rol_id,es_principal) SELECT $1,id,TRUE FROM roles WHERE codigo='administrador'", [user.rows[0]?.id]);
  if (role.rowCount !== 1) throw new Error('Rol administrador no disponible');
  const version = await client.query<{ version: string }>('UPDATE sync_state SET version=version+1 WHERE id=1 RETURNING version::text');
  await client.query("INSERT INTO noticias(id,titulo,contenido,version,creado_por) VALUES ($1,'Noticia de demostración','Contenido sintético de ejemplo',$2,$3)", [randomUUID(), version.rows[0]?.version, user.rows[0]?.id]);
  await client.query(`INSERT INTO quejas(id,folio,categoria_id,estado_id,remitente_usuario_id,anonima,tipo,gravedad_reportada,asunto,descripcion)
    SELECT $1,'FLC-DEMO-0001',(SELECT id FROM categorias_queja WHERE codigo='OTRO'),(SELECT id FROM estados_queja WHERE codigo='RECEIVED'),$2,FALSE,'SUGERENCIA','BAJA','Ejemplo sintético','Reporte de demostración'`, [randomUUID(), user.rows[0]?.id]);
};
