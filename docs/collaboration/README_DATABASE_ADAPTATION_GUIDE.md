# Guía de adaptación de bases de datos y módulos

> **Contexto:** esta guía refleja su fase o tema original. Para el estado integrado actual, permisos, migración 004, Web y Render consulta el [índice principal](../../README.md).

Esta guía describe cómo integrar trabajo previo en la rama
`integration/falcon-unified-api` sin duplicar la base, la identidad, la API ni
los servicios de FALCÓN. Refleja el estado publicado de la Fase 1.1.

## Arquitectura vigente

```text
Frontend Expo / Web
        ↓
API unificada Express + TypeScript :3000
        ↓
PostgreSQL falcon_db :5432
```

En móvil:

```text
Expo
├── API HTTP
├── SQLite falcon_local.db
└── SecureStore
```

- El frontend nunca se conecta directamente a PostgreSQL.
- Todos los módulos usan el mismo backend Express/TypeScript.
- No existe un gateway activo ni un microservicio separado de noticias.
- No se crea una base PostgreSQL independiente por módulo.
- PostgreSQL es la fuente central de verdad; SQLite es caché y soporte
  local-first.

## Base de datos canónica

La base oficial de desarrollo es `falcon_db` y el esquema es `public`. La
identidad se modela con:

| Tabla | Función real |
| --- | --- |
| `colaboradores` | Perfil laboral: `numero_empleado`, nombre, correo, puesto, área y estado `activo`. |
| `usuarios` | Cuenta de acceso vinculada uno a uno con un colaborador; contiene `password_hash`, estado `activo` y `token_version`. |
| `roles` | Catálogo de roles mediante `codigo` y `nombre`. |
| `usuario_roles` | Relación entre cuentas y roles; `es_principal` determina el rol principal de sesión. |

### Modelo antiguo y modelo actual

El código histórico usaba `empleados`, `cuentas_acceso` y una columna `rol`.
No se deben recrear en paralelo.

| Modelo antiguo | Modelo actual |
| --- | --- |
| `empleados` | `colaboradores` |
| `cuentas_acceso` | `usuarios` |
| columna `rol` | `roles` + `usuario_roles` |
| `codigo_empleado` | `numero_empleado` |
| estado empleado | `colaboradores.activo` |
| estado cuenta | `usuarios.activo` |
| password hash | `usuarios.password_hash` |
| sin revocación | `usuarios.token_version` |

### Tablas disponibles

| Área | Tablas reales |
| --- | --- |
| Identidad | `colaboradores`, `usuarios`, `roles`, `usuario_roles` |
| Sincronización y noticias | `sync_state`, `noticias`, `sync_operations` |
| Quejas | `categorias_queja`, `estados_queja`, `quejas` |
| Auditoría | `auditoria_eventos` |
| Infraestructura | `schema_migrations` |

`schema_migrations` es creada por el runner antes de aplicar los archivos SQL.
No es una migración adicional.

## SQLite móvil y sesión

`frontend/src/storage/database.ts` abre `falcon_local.db` y crea estas tablas:

- `sync_metadata`: versión central, fecha de sincronización e identificador del
  dispositivo;
- `cached_profile`: copia local temporal del perfil público;
- `directory_cache`: caché del directorio;
- `news_cache`: noticias sincronizadas y pendientes;
- `outbox`: operaciones locales pendientes o en conflicto.

Las contraseñas no se guardan en SQLite. El JWT y su vencimiento se guardan en
SecureStore mediante `frontend/src/storage/session.ts`. SQLite no reemplaza a
`falcon_db`: sólo aporta caché, outbox y continuidad local-first.

## Ya tenía tablas o una BD para mi módulo, ¿qué hago?

1. Identificar las tablas que creó y la funcionalidad que representan.
2. Compararlas contra las tablas publicadas de `falcon_db`.
3. Clasificar cada tabla como `YA EXISTE`, `SE PUEDE ADAPTAR` o
   `REALMENTE NUEVA`.
4. Si ya existe, adaptar modelos, repositorios y consultas.
5. Si se puede adaptar, conservar la regla de negocio y mapearla al esquema
   canónico.
6. Si realmente es nueva, justificarla y proponer una migración incremental.
7. No crear tablas, usuarios, bases o conexiones duplicadas.

**No se tira la lógica útil; se adapta al esquema canónico.**

### Ejemplo: empleados

Antes:

```sql
SELECT *
FROM empleados
WHERE codigo_empleado = $1;
```

Ahora, con columnas reales:

```sql
SELECT id, numero_empleado, nombre, correo, puesto, area, activo
FROM colaboradores
WHERE numero_empleado = $1;
```

### Ejemplo: cuentas y roles

Antes, una consulta dependía de `cuentas_acceso` y su columna `rol`. Ahora la
relación es:

```text
usuarios
   ↓
usuario_roles
   ↓
roles
```

Consulta parametrizada de referencia:

```sql
SELECT
  u.id AS usuario_id,
  c.numero_empleado,
  r.codigo AS rol,
  ur.es_principal
FROM usuarios AS u
JOIN colaboradores AS c ON c.id = u.colaborador_id
JOIN usuario_roles AS ur ON ur.usuario_id = u.id
JOIN roles AS r ON r.id = ur.rol_id
WHERE c.numero_empleado = $1
  AND c.activo = TRUE
  AND u.activo = TRUE
ORDER BY ur.es_principal DESC, r.id
LIMIT 1;
```

Los valores se envían como parámetros; no se concatenan en el SQL.

## Noticias, quejas y auditoría

### Noticias

Noticias ya usa `noticias`, `sync_state` y, para el outbox recibido,
`sync_operations`. No crear `noticias_db`, `news`, `noticias_service_db`, otra
instancia PostgreSQL ni un servicio en otro puerto. La lectura requiere una
cuenta activa; la escritura requiere `editor_noticias` o `administrador`.

### Quejas

El buzón usa `categorias_queja`, `estados_queja` y `quejas`. Los reportes nuevos son identificados y requieren sesión; el remitente procede del JWT. Los colaboradores consultan sus propios casos. La bandeja y el PDF requieren el rol `administrador` vigente. Se conservan históricos anónimos sin inventar remitente.

### Auditoría

`auditoria_eventos` es la bitácora central de eventos funcionales y
administrativos. No crear otro audit log salvo un requisito justificado. Nunca
guardar contraseñas, JWT, secretos ni la identidad del remitente de una queja
anónima en `detalles`.

## Migraciones

Las migraciones presentes son `001_auth.sql`, `002_offline_sync.sql`, `003_complaints_audit.sql`, `004_falcon_te_escucha.sql` y `005_complaint_categories.sql`. No edites migraciones aplicadas. Antes de crear otra, verifica el siguiente número disponible en la rama actual e integra y renumera únicamente migraciones aún no aplicadas. Consulta el [manual técnico](../MANUAL_TECNICO_FALCON.md).

## Seeds

Los componentes reales son:

- `backend/src/database/seed-data.ts`: fixtures sintéticos;
- `backend/src/scripts/seed-dev.ts`: seed completo, expuesto como `db:seed`;
- `backend/src/scripts/seed-demo-user.ts`: cuenta demo, expuesta como
  `db:seed-demo`.

Usar sólo datos dummy. `DEMO_PASSWORD` es local, debe tener entre 12 y 128
caracteres y sólo se entrega al proceso para generar el hash bcrypt. Nunca se
versionan contraseñas, datos personales reales ni un `.env`.

## Variables de entorno

Cada colaborador mantiene su propio `.env` ignorado. Los nombres reales del
backend son:

```text
NODE_ENV
HOST
PORT
DB_HOST
DB_PORT
DB_NAME
DB_USER
DB_PASSWORD
JWT_SECRET
CORS_ORIGINS
DOTENV_CONFIG_PATH
DEMO_PASSWORD
RUN_DB_INTEGRATION
```

El frontend usa:

```text
EXPO_PUBLIC_API_URL
```

No se documentan ni versionan valores reales.

## Conexión PostgreSQL y API unificada

`backend/src/config/database.ts` contiene el único `createPool`. El proceso lo
crea una vez en `backend/src/server.ts` y lo comparte con los repositorios. Un
módulo nuevo debe recibir y reutilizar ese pool; no debe crear un `new Pool(...)`
propio.

La API se consume en:

```text
http://<host>:3000
```

- Swagger: `/docs`
- OpenAPI JSON: `/openapi.json`

No se crea otro Swagger ni otro puerto para noticias, quejas o directorio.

## Endpoints disponibles

Consulta el contrato actual en `/docs` y `/openapi.json` con la API en ejecución. El conteo y los permisos de la Fase 1.1 histórica ya no describen los módulos integrados. La API comprueba sesión, rol y titularidad; el cliente no concede permisos.

## No fusionar ramas antiguas completas

No hacer:

```bash
git merge feature/sesion-web-falcon
```

ni equivalentes sólo para traer una funcionalidad. Las ramas antiguas pueden
contener otro backend, otro frontend o el modelo de identidad anterior. La
adaptación se hace por funcionalidad.

Sí se pueden reutilizar:

- reglas de negocio;
- pantallas y componentes;
- validaciones;
- DTOs adaptables;
- consultas una vez adaptadas;
- casos de prueba;
- comportamiento esperado.

## Flujo Git

Mientras Fase 1.1 siga como rama de integración, cada colaborador parte de
`integration/falcon-unified-api`:

```bash
git fetch origin
git switch integration/falcon-unified-api
git pull --ff-only
git switch -c feature/falcon-<modulo>
```

Ejemplos:

```text
feature/falcon-news-ui
feature/falcon-directory-ui
feature/falcon-complaints
feature/falcon-admin
```

El pull request de cada feature debe apuntar a
`integration/falcon-unified-api`, no directamente a `master`, salvo una
decisión posterior del equipo.

## Desarrollo local

Los comandos siguientes corresponden a los scripts versionados actuales.

1. Clonar y seleccionar la rama:

   ```powershell
   git clone https://github.com/AraHdzRey/falcon-app.git
   cd falcon-app
   git switch integration/falcon-unified-api
   ```

2. Instalar el backend y crear un `.env` local a partir del ejemplo:

   ```powershell
   cd backend
   npm ci
   Copy-Item .env.example .env
   git check-ignore .env
   ```

3. Crear `falcon_db` si todavía no existe y completar localmente el `.env`.
   PostgreSQL debe permanecer detrás de la API.
4. Aplicar las migraciones:

   ```powershell
   npm run db:migrate
   ```

5. Cargar y verificar los datos sintéticos:

   ```powershell
   $env:DEMO_PASSWORD = Read-Host 'Contraseña dummy temporal'
   npm run db:seed
   npm run db:verify
   Remove-Item Env:DEMO_PASSWORD
   ```

6. Levantar el backend:

   ```powershell
   npm run dev
   ```

7. Abrir Swagger en `http://127.0.0.1:3000/docs` y comprobar
   `/health` y `/health/db`.
8. En otra consola, instalar y levantar el frontend:

   ```powershell
   cd frontend
   npm ci
   Copy-Item .env.example .env.local
   git check-ignore .env.local
   npm start
   ```

Antes de proponer cambios ejecutar, según el paquete modificado:

```powershell
npm run typecheck
npm run lint
npm run build
npm test
```

El frontend no define `build`; allí se ejecutan `typecheck`, `lint` y `test`.

### `falcon_test`

`falcon_test` se reserva para pruebas PostgreSQL destructivas. Las
protecciones reales exigen simultáneamente `NODE_ENV=test` y
`DB_NAME=falcon_test` para `test:db`. Seeds y reset sólo aceptan `falcon_db` o
`falcon_test` y abortan con `NODE_ENV=production`. Nunca usar una base de
producción, externa o con información que deba conservarse.

## Checklist para colaboradores

```text
[ ] Partí de integration/falcon-unified-api
[ ] Revisé las tablas existentes
[ ] No dupliqué tablas
[ ] No creé otra BD
[ ] No creé otro sistema de usuarios
[ ] Uso falcon_db
[ ] Reutilizo la conexión PostgreSQL actual
[ ] Mis consultas están parametrizadas
[ ] Sólo agregué migración si era necesaria
[ ] Actualicé seeds si corresponde
[ ] Usé datos sintéticos
[ ] Agregué/actualicé tests
[ ] Actualicé OpenAPI si añadí endpoint
[ ] No subí .env
[ ] No subí contraseñas
[ ] No subí tokens
[ ] No subí IP personal
[ ] Typecheck pasa
[ ] Lint pasa
[ ] Build pasa
[ ] Tests pasan
[ ] Swagger funciona
```

## Plantilla de adaptación

```text
Nombre:

Módulo:

Branch:

Código/BD que ya tenía:

Tablas anteriores:

Tablas canónicas equivalentes:

Endpoints anteriores:

Endpoints actuales que utilizará:

Migración nueva:
YES / NO

Seed nuevo:
YES / NO

OpenAPI:
UPDATED / NOT REQUIRED

Tests:

Estado:
```

## Diagramas de decisión

Para una tabla que ya existe:

```text
TRABAJO ANTERIOR
       ↓
Identificar funcionalidad útil
       ↓
Comparar con falcon_db
       ↓
┌────────────────────┐
│ Tabla ya existente │
└─────────┬──────────┘
          ↓
 Adaptar repositorio
          ↓
    API unificada
          ↓
        Tests
          ↓
       Swagger
```

Para una entidad realmente nueva:

```text
No existe tabla
      ↓
Justificar modelo
      ↓
Nueva migración
      ↓
Seed dummy
      ↓
Repositorio/API
      ↓
Tests/OpenAPI
```
