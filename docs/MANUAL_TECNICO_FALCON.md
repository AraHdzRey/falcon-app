# Manual técnico FALCÓN

[Índice principal](../README.md) · [Demo y Docker](../README_DEMO_FALCON.md) · [Render](../README_RENDER_FALCON.md)

**Versión:** etapas 1–7 y fases 9–15 · **Alcance:** desarrollo y demo académica con datos sintéticos, no producción empresarial.
La rama canónica es `integration/falcon-unified-api`; verifique su HEAD antes de preparar el entorno. La guía histórica solicitada `FALCON_Manual_Instalacion_Paso_a_Paso_Equipo(2).docx` no se encontró; no se usó como fuente.

## Arquitectura

```text
Presentación: Expo 57 / React Native — Android, iOS y Web
  Android/iOS: SecureStore + SQLite + outbox; Web: sesión y vista en memoria
                    ↓ HTTP + JWT Bearer
Negocio: Express + TypeScript — autenticación, roles, módulos y auditoría
                    ↓ repositorios PostgreSQL
Datos: PostgreSQL 18 — esquema canónico y migraciones 001–005
```

El teléfono no se conecta directamente a PostgreSQL. Docker ofrece API y base aislada o API conectada a PostgreSQL local. Render aloja una API y una base demo independiente y sintética, según evidencia compartida por Emiliano el 30 de noviembre de 2026; sus controles de proxy/TLS requieren revisión independiente.

## Componentes y versiones

El repositorio contiene `backend/src`, `backend/tests`, `backend/migrations`, `frontend/src`, `frontend/tests`, `docs/`, `compose.yaml`, `compose.local-postgres.yaml` y `render.yaml`. Backend declara Node >=24 <25 y npm >=11 <12. Frontend declara Expo `~57.0.33`, React Native `0.86.3`, React `19.2.3`, SQLite y SecureStore. Véase [índice de documentación](README.md).

En Windows instale Git, Node 24/npm 11, PostgreSQL 18 o Docker Desktop y Expo Go compatible; verifique con `git --version`, `node --version`, `npm --version`, `docker version` o `psql --version`. Desde cada carpeta ejecute `npm ci`. Los secretos se introducen localmente; nunca se versionan. Instrucciones completas y requisitos de red: [guía de demo](../README_DEMO_FALCON.md).

## API, esquema y permisos

La API está en `backend/src`, con Swagger `/docs`, OpenAPI `/openapi.json`, salud `/health` y `/health/db`. Se ejecuta con `npm run dev` o `npm run build` seguido de `npm start`. Configure `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` de al menos 64 caracteres, `HOST`, `PORT` y `CORS_ORIGINS`; `DATABASE_URL` es alternativa. El cliente usa `EXPO_PUBLIC_API_URL`, sin credenciales de BD; admite HTTPS con dominio o HTTP con IPv4 privada y puerto. El timeout predeterminado es 75 s para HTTPS y 5 s local, configurable con `EXPO_PUBLIC_API_TIMEOUT_MS` (1000–180000 ms). La conexión real con Render requiere validación.

`001_auth.sql` crea identidad y roles; `002_offline_sync.sql`, Noticias y sincronización; `003_complaints_audit.sql`, quejas y auditoría; `004_falcon_te_escucha.sql` amplía el buzón sin borrar ni reasignar históricos; `005_complaint_categories.sql` agrega las categorías nuevas. No edite migraciones aplicadas. Ejecute `npm run db:migrate` únicamente en la base autorizada. El seed de desarrollo busca preservar cuentas, contraseñas, roles y sesiones existentes e inserta fixtures ausentes; úselo únicamente en un entorno de desarrollo sintético y autorizado.

JWT Bearer se verifica junto con cuenta, sesión y rol vigente. Los roles canónicos son `colaborador`, `capital_humano`, `responsable_quejas`, `editor_noticias`, `administrador`, `director` y `auditor`. Colaboradores consultan directorio, Noticias y sus reportes identificados; `editor_noticias` gestiona Noticias; `administrador` accede al dashboard agregado y bandeja/PDF. La API permite leer la lista administrativa de colaboradores también a `capital_humano` y `director`, pero la pantalla actual de gestión se reserva al administrador; las mutaciones requieren administrador. `auditor` accede a eventos técnicos redactados, no a la bandeja de quejas. Ser TI no concede automáticamente permisos. La distribución empresarial de acceso al buzón y escalamiento aún requiere aprobación.

Android/iOS usan SQLite y outbox para operaciones admitidas; las bajas de Noticias se propagan al sincronizar. Web consulta la API en línea y mantiene una vista temporal en memoria, sin cola offline; al recargar debe iniciar sesión. El PDF usa Bearer, no tickets públicos: Web descarga Blob temporal; iOS/Android usan caché privada y compartir. Validación física nativa pendiente.

## Docker: dos modalidades

Antes de comenzar, configure en PowerShell `FALCON_DOCKER_DB_PASSWORD`, `FALCON_DOCKER_JWT_SECRET` y, sólo para el seed aislado, `DEMO_PASSWORD` mediante entrada oculta como explica la [guía de demo](../README_DEMO_FALCON.md#etapa-7-docker-local-y-render-preparación). No imprima ni escriba secretos en Git.

**A. Aislado:** `compose.yaml` ejecuta API y PostgreSQL como servicios separados; la base `falcon_docker_demo` usa volumen `falcon_demo_data`, no publica el puerto 5432 y la API usa `db:5432`.

```powershell
docker compose config --quiet
docker compose build
docker compose up -d
docker compose exec api node dist/scripts/migrate.js
docker compose run --rm --no-deps -e DEMO_PASSWORD -e FALCON_DOCKER_SEED=YES api node dist/scripts/seed-docker.js
docker compose ps
docker compose exec db pg_isready -U falcon_demo -d falcon_docker_demo
docker compose logs --tail 100 api
curl.exe -i http://127.0.0.1:3000/health
curl.exe -i http://127.0.0.1:3000/health/db
docker compose stop
```

El seed sintético rechaza una base con datos y no se repite automáticamente. El puerto API puede cambiar con `FALCON_API_PORT`; por defecto se publica sólo en `127.0.0.1`. Para LAN se requiere autorización y `FALCON_API_BIND` adecuado.

**B. PostgreSQL local:** `compose.local-postgres.yaml` sobre el archivo base configura `host.docker.internal:5432/falcon_db`; no arranca la base Docker ni ejecuta migraciones o seed. Configure `FALCON_LOCAL_DB_USER` y `FALCON_LOCAL_DB_PASSWORD` por entrada oculta; `FALCON_DOCKER_DB_PASSWORD` es exigida por interpolación aunque no se use en este modo.

```powershell
docker compose -f compose.yaml -f compose.local-postgres.yaml config --quiet
docker compose -f compose.yaml -f compose.local-postgres.yaml up -d --no-deps api
docker compose -f compose.yaml -f compose.local-postgres.yaml ps
docker compose -f compose.yaml -f compose.local-postgres.yaml logs --tail 100 api
curl.exe -i http://127.0.0.1:3000/health/db
docker compose -f compose.yaml -f compose.local-postgres.yaml stop api
```

`stop` conserva los volúmenes. No use `docker compose down -v`. No cambie firewall, `pg_hba.conf` ni escucha de PostgreSQL sin autorización. Si la conexión falla, compruebe servicio, credenciales y conectividad desde Docker antes de cualquier ajuste.

## Render, pruebas y mantenimiento

Render utiliza `backend/Dockerfile` y PostgreSQL propio mediante URL interna; **no ejecuta Docker Compose**. `render.yaml` selecciona planes gratuitos y prohíbe acceso externo inicialmente. El inicializador externo exige URL y base demo exactas, TLS verificado y base vacía; no se ha probado en Render. Su proxy y TLS interno requieren validación antes de exponer la demo. Véase el procedimiento y límites en la [guía de demo](../README_RENDER_FALCON.md).

En backend: `npm run typecheck`, `npm run lint`, `npm run build`, `npm test`; en frontend: `npm run typecheck`, `npm run lint`, `npm test`, `npm run web`. No confunda pruebas omitidas o mocks con integración real. Hay evidencia previa de Docker aislado, lectura de `falcon_db` y PDF sintético en Edge; Android/iOS y A/B/C físicos, persistencia y controles internos de Render siguen pendientes.

Antes de mantenimiento, acuerde respaldo y restauración en una copia aislada; no borre volúmenes ni use `db:reset` sobre bases compartidas. Ante 401 revise sesión; 403, rol vigente; `/health/db` 503, conectividad y configuración sin mostrar contraseñas. Ante fallos Web revise `EXPO_PUBLIC_API_URL`, CORS y conexión. Los ocho avisos moderados de `minimatch` y paquetes transitivos de herramientas constan en la [integración](../README_INTEGRACION_FALCON.md).


## Administración y auditoría (Fase 8)

Las pantallas de Araceli consumen la API existente. El rol `administrador` gestiona colaboradores, roles y cuentas; al cambiar un rol se revocan sesiones existentes. `/admin/audit` ofrece alcance completo al administrador y una lista técnica filtrada y redactada al `auditor`. No se añade un rol `ti`: el área de trabajo no concede permisos. La autorización efectiva siempre se comprueba en la API.

Los cambios de rol y estado usan transacciones y bloqueo para proteger el último administrador activo. Una prueba PostgreSQL aislada validó filtrado, revocación y concurrencia; la base temporal se eliminó. No se modifican migraciones 001–004 ni se almacenan datos confidenciales del buzón en esta vista. Trabajo de origen: `aa31389`, `46e3fe4`, `90f1faa`, `9bcc566`.


## Privacidad del directorio — Fase 8.1

`GET /directory` y el directorio de `GET /sync/changes` devuelven exclusivamente `id`, `name`, `email`, `position` y `area`; no exponen números de empleado, roles ni estados de cuenta ajenos. Como `correo` no distingue personal de corporativo, `FALCON_CORPORATE_EMAIL_DOMAINS` establece dominios exactos aprobados separados por coma; vacío o inválido devuelve correo `null`. Verificar la propiedad de la cuenta sigue siendo responsabilidad del proceso empresarial. El perfil propio y el endpoint administrativo autorizado mantienen sus respectivos contratos. El directorio se devuelve completo en cada sincronización, incluso cuando Noticias es incremental. Las cuentas desactivadas dejan de aparecer en la próxima respuesta; offline puede mostrarse una copia anterior.

Configura la variable en `backend/.env` o en el entorno del servicio; por ejemplo, para pruebas sintéticas en PowerShell desde la raíz, sin modificar bases reales:

```powershell
$env:FALCON_CORPORATE_EMAIL_DOMAINS = 'example.test'
```

`example.test` es únicamente un dominio reservado de prueba: sustituirlo por los dominios empresariales expresamente aprobados antes de publicar correos reales. Compose transmite esta variable opcional y Render requiere configurarla en el servicio cuando proceda. Después de cambiarla, reinicia sólo la API. No se ha configurado ningún dominio empresarial durante esta revisión.

La primera apertura de cada base SQLite por cuenta elimina sólo el directorio con esquema anterior y lo sustituye por una tabla de campos públicos. Las demás tablas y la versión de sincronización se conservan. Hasta la siguiente sincronización el directorio puede estar vacío. Web mantiene sus datos sólo en memoria. Actualiza frontend y backend juntos: no se garantiza compatibilidad con versiones anteriores del cliente. La purga sólo afecta bases por cuenta abiertas por esta versión; no borra respaldos ni archivos heredados no abiertos.


## Estados visibles de reportes — Fase 11

El frontend traduce `RECEIVED` a «Caso abierto», `UNDER_REVIEW` y `RESOLVED` a «En revisión», y `CLOSED` a «Cerrado». El detalle administrativo identifica `RESOLVED` como atendido, pendiente de cierre formal. No cambian los códigos, las transiciones, PostgreSQL ni los permisos. Para evitar ambigüedad, el selector administrativo conserva las cuatro opciones internas con descripciones diferentes.

El filtro agrupado realiza dos solicitudes usando los valores internos admitidos, combina los totales y muestra los 50 casos más recientes; el dashboard suma `inProgress + resolved` sin alterar el contrato ni la suma total. Como las solicitudes no comparten una transacción, los cambios concurrentes pueden afectar la instantánea; ante duplicados se pide actualizar. La exportación del grupo solicita dos PDF por separado, manteniendo Bearer y sin poner tokens en las URL. La prueba física de descarga doble queda pendiente.

## Categorías de reportes — Fase 12

`005_complaint_categories.sql` inserta cinco códigos nuevos sin modificar los anteriores ni reasignar reportes. El frontend sólo presenta categorías nuevas activas confirmadas por `GET /complaint-categories`; los históricos siguen mostrando su nombre original. La API conserva los códigos antiguos para clientes anteriores. Antes de distribuir el frontend, aplicar la migración mediante el procedimiento autorizado de cada entorno y verificar el catálogo. No se alteran roles ni se ejecuta seed automáticamente.

El inicializador Render enumera explícitamente 001–005 en orden y verifica el número registrado. La prueba automatizada utiliza llamadas simuladas, sin conexión ni ejecución SQL; la inicialización en Render real sigue pendiente. Su ejecución explícita para una base demo vacía también inserta datos sintéticos. El arranque de la API no ejecuta migraciones ni seed. Esta actualización documental no modificó Render; Emiliano confirmó por separado la aplicación de 005 en la base demo.

## Folios y seguimiento

La creación reintenta hasta tres transacciones únicamente ante `23505` de `quejas_folio_key`. El folio no se modifica al actualizar un caso. El cliente solicita páginas de 50 y refresca sus casos al recuperar conexión, sin agregar contenido confidencial a SQLite. La paginación por desplazamiento no constituye una instantánea frente a inserciones concurrentes.


Para instalar Expo SDK 57 y elegir Render o Docker local, consulta el [instructivo de Expo y Render](../INSTRUCTIVO_EXPO_RENDER.md). Expo Web fue reportado funcionando con Render; las pruebas físicas Android/iOS y la persistencia siguen pendientes.

## Indicadores y calendario laboral

`GET /admin/dashboard` exige JWT y rol administrador y devuelve agregados sin identidades: total, categorías históricas y nuevas, y los cuatro estados. El frontend suma `UNDER_REVIEW + RESOLVED`. La primera respuesta no tiene timestamp verificable y se devuelve como no disponible.

Para el plazo provisional, el servidor cuenta 72 horas desde `creado_en` entre 09:00 y 18:00, lunes a viernes, con zona `America/Mexico_City`; excluye fechas `YYYY-MM-DD` en `FALCON_BUSINESS_HOLIDAYS`, separadas por comas. Un valor inválido produce error; vacío no excluye festivos. Ejemplo sintáctico para pruebas: `FALCON_BUSINESS_HOLIDAYS=2026-12-01`; no representa un festivo aprobado. El vencimiento exacto se considera dentro del plazo. `CLOSED` se excluye, mientras `RESOLVED` permanece activo hasta el cierre formal. No se guarda el resumen en SQLite ni se afirma cumplimiento de SLA. Las pruebas de calendario usan fechas inyectadas; las pruebas físicas quedan pendientes.

La implementación actual recorre días de forma síncrona y tiene un hallazgo de rendimiento pendiente de optimización. Compose y `render.yaml` no transmiten automáticamente `FALCON_BUSINESS_HOLIDAYS`; definirla en la computadora anfitriona no basta para que el contenedor la reciba. No hay un calendario corporativo confirmado. El cambio de cálculo y configuración está fuera de esta actualización documental.
