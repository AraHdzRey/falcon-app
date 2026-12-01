# FALCÓN — Integración, evidencia y pendientes

[Índice principal](README.md) · [Guía Render](README_RENDER_FALCON.md) · [Manual técnico](docs/MANUAL_TECNICO_FALCON.md)

Este documento describe las etapas integradas en `integration/falcon-unified-api`.
Comprueba el HEAD remoto antes de usarla: la rama conectada a Render puede ser
diferente y debe verificarse con Emiliano.

## Siete etapas y trazabilidad

| Etapa | Contenido | Commit local | Atribución registrada |
| --- | --- | --- | --- |
| 1 | Inicio, directorio, perfiles, navegación y caché de Ara | `7dfc571` | Araceli; fuente `dfe1205` |
| 2 | Baja lógica de Noticias, versiones y sincronización offline | `e778b70` | Emiliano; fuente `6c94ebd` |
| 3 | Listado, búsqueda y gestión móvil de Noticias | `af0fdfb` | Emiliano; fuentes `7fc4cb7`, `9a50b8e` |
| 4 | Backend de Falcón te escucha, históricos y PDF seguro | `adde968` | Emiliano; `6eb3b37`, fixes `beb53bd`, `048b24d` |
| 5 | Buzón móvil, históricos y PDF autenticado | `3fb402c` | Emiliano y Araceli; `bcae9b4`, fix `76a932c` |
| 6 | Dashboard administrativo | `929e031` | Integración de Antonio; diseño de Ara |
| 7 | Docker, Render preparado y Web | `ca2bbac`, `459c14b`, `9ccae78` | Integración de Antonio; trabajos anteriores conservados |

Los commits de integración seleccionan y adaptan código de las ramas fuente;
las atribuciones y referencias se registran en sus mensajes. No son fusiones
completas de los PR originales.

## Arquitectura y alcance implementado

```text
Presentación: React Native / Expo SDK 57
             SQLite + outbox y SecureStore por dispositivo
       ↓ HTTP + JWT Bearer
Negocio:     API única Express + TypeScript; reglas, roles y auditoría
       ↓ repositorios / consultas parametrizadas
Datos:       PostgreSQL; migraciones 001–005 y esquema canónico
```

El dispositivo no se conecta directamente a PostgreSQL. Para el entorno local,
la API usa la base `falcon_db` local; SQLite conserva caché y operaciones
permitidas pendientes. Una sola API presta auth, directorio, perfiles,
administración, Noticias, quejas y sincronización. Swagger está en `/docs` y
OpenAPI en `/openapi.json` cuando la API está levantada.

- El cliente presenta inicio, directorio, perfiles, Noticias y Falcón te
  escucha. La creación de noticias puede entrar al outbox; edición y retiro
  usan la API. La prueba física de las pantallas en esta integración está
  pendiente.
- Noticias usa UUID, búsqueda `search`, baja lógica, auditoría y versiones.
  `removedNewsIds` permite retirar entradas locales; la asignación de versiones
  se serializa y la lectura usa una instantánea consistente. Una operación
  pendiente no debe reactivar una noticia retirada.
- El buzón exige sesión para crear reportes identificados y consultar casos
  propios. El remitente proviene de la sesión, no del cuerpo enviado. Tipo,
  categoría y gravedad reportada son obligatorios para nuevos casos.
- La API concede la bandeja general, gestión y PDF al rol `administrador`
  vigente. Un usuario sin ese rol no obtiene acceso por ser de TI. Esto es el
  control actualmente implementado; no equivale a una aprobación empresarial
  de la distribución de responsabilidades confidenciales.
- Los PDF requieren Bearer y autorización vigente, sin URL pública de ticket.
  La app usa caché temporal privada y la hoja nativa para compartir. Se programa
  limpieza diferida y se revisan archivos antiguos al abrir el módulo; la
  compatibilidad y limpieza físicas en cada plataforma siguen pendientes.
- La migración 004 conserva el CHECK histórico de 003 y no borra ni reasigna
  reportes o actores. Un trigger exige identidad, tipo y gravedad reportada en
  nuevas inserciones. Los históricos pueden mantener remitente y clasificación
  desconocidos; las vistas muestran etiquetas de histórico.

No modificar migraciones ya aplicadas. `db:seed` es exclusivo de desarrollo aislado. Inserta fixtures ausentes sin restablecer datos, sesiones, roles ni noticias existentes; exige contraseña para las cuentas nuevas. Una coincidencia de identificador con correo distinto detiene el seed. Sigue [datos sintéticos](docs/database/DUMMY_DATA.md) y no lo ejecutes sobre datos reales.

## Evidencia y límites

### Etapa 7: Docker y Render

- **Implementado:** Dockerfile de API, Compose con PostgreSQL aislado y volumen,
  comprobaciones de salud, soporte `DATABASE_URL` y seed limitado a una base
  Docker vacía, modo opcional para PostgreSQL local y descarga PDF Web con
  Bearer. No se ejecutan migraciones ni seed automáticamente.
- **Probado:** suites de backend y frontend; Compose y build Docker; en una base
  Docker aislada, migraciones 001–004, seed sintético, endpoints y persistencia
  tras reiniciar. También se verificó una conexión autenticada de sólo lectura
  desde un contenedor al PostgreSQL local, sin cambios en esa base. El volumen
  de prueba se conserva. La API Docker se validó también con `falcon_db`
  mediante una transacción de sólo lectura. En Edge se abrió un PDF sintético
  con sesión simulada y API real aislada.
- **Preparado:** blueprint para un servicio web y PostgreSQL en Render; la
  conexión interna propuesta no usa TLS y el JWT se configura como secreto.
- **Pendiente:** probar el inicializador externo sobre una base demo Render real. La capa
  gratuita no ofrece shell ni jobs puntuales. La configuración de un salto del
  proxy tiene pruebas simuladas; su topología y límite deben validarse en Render
  antes de exponer la demo. Posteriormente Emiliano confirmó el servicio Render activo en `integration/falcon-unified-api` y la migración 005 aplicada a `falcon_render_demo`; proxy y TLS internos no han sido auditados por separado. En Web,
  la sesión vive sólo en memoria y opera en línea mediante la API sin cola ni
  SQLite offline. Edge mostró EN LÍNEA y PDF HTTP 200 con sesión simulada y
  backend sintético aislado; no sustituye las pruebas físicas.

Las instrucciones, límites y riesgos se encuentran en la
[guía de demostración](README_DEMO_FALCON.md#etapa-7-docker-local-y-render-preparación).

### Etapa 6: panel administrativo

El inicio de un usuario con rol `administrador` presenta indicadores agregados
de Noticias publicadas y retiradas, colaboradores activos y reportes por estado
y gravedad, con accesos a Noticias, Falcón te escucha, directorio y perfil.
`GET /admin/dashboard` exige Bearer vigente y rol `administrador`, responde
`{ status, summary: { news, complaints, directory } }` y no entrega detalles
de reportes. Los conteos se calculan en PostgreSQL; el cliente no los guarda
en SQLite. Si no están disponibles, muestra el estado correspondiente y permite
reintentar. La pertenencia a TI no concede acceso por sí sola.

La navegación autenticada tiene ocho estados principales para los perfiles
existentes: inicio, directorio, perfil de colaborador, noticias, detalle de
noticia, Falcón te escucha, perfil propio y más. El administrador ve el panel
en inicio; los accesos y acciones dentro de cada módulo dependen de su rol.
El inicio de sesión es una pantalla independiente sin autenticar. Los subflujos
y las ventanas de los módulos no están contados como estados principales.
La validación física Android/iOS sigue pendiente.

Validación de esta etapa: frontend typecheck y lint PASS, 41 pruebas PASS;
backend typecheck, lint y build PASS, 34 pruebas PASS y 5 omitidas en la
suite normal. La consulta agregada del dashboard pasó además una prueba
PostgreSQL real en una base temporal aislada, que se eliminó al finalizar.

En la validación local de los cinco commits se obtuvieron backend typecheck,
lint y build PASS; backend **33 PASS / 0 FAIL / 4 SKIP** en la suite normal; y
frontend **38 PASS / 0 FAIL**, con typecheck y lint PASS. Las pruebas de
contratos del cliente incluyen respuestas simuladas: no equivalen por sí solas
a una ejecución en dispositivo.

Se reportaron pruebas PostgreSQL reales en bases temporales aisladas para
migraciones 001–004, conservación de históricos y auditoría, identidad y PDF,
y concurrencia y baja de Noticias. Las bases temporales de las últimas
ejecuciones se eliminaron. Estas evidencias no prueban una instalación de
producción. Las pruebas físicas Android/iOS y A/B/C de esta integración siguen
**pendientes**. No se debe presentar la demostración móvil como validada sin
registrar esos resultados.

## Diferencias con Proyecto FALCÓN V6 y revisión del director

La V6 disponible describe reportes identificados **o anónimos**; la decisión
posterior del equipo elimina los nuevos reportes anónimos, conservando los
históricos. Actualizar V6, requisitos, diagramas y guiones para reflejar esa
decisión y obtener la aprobación funcional correspondiente. V6 menciona
responsables de quejas y Capital Humano; el código actual concede la bandeja
al rol administrador. Definir y aprobar el reparto de acceso antes de afirmar
que la separación empresarial está completa.

La separación en tres capas, el uso de API/PostgreSQL y la caché offline tienen
implementación y evidencia técnica. Quedan por validar con la empresa los
procedimientos de confidencialidad, clasificación, escalamiento, atención y
protección de colaboradores. No se afirma aquí una política legal o interna.
El resumen de la reunión es una fuente secundaria; la verificación directa del
audio del director continúa pendiente. No se atribuyen citas textuales al
director sin esa comprobación.

## Actividades para terminar

1. Revisar el PR de integración y registrar su resultado y HEAD final.
2. Probar Android e iOS, incluida sesión, roles, buzón y descarga/limpieza de
   PDF; ejecutar la prueba física A/B/C y registrar evidencia.
3. Acordar con responsables funcionales y empresa los permisos del buzón,
   tratamiento, gravedad, escalamiento y confidencialidad; implementar y probar
   los cambios aprobados.
4. Actualizar V6 y la documentación de requisitos. Verificar directamente el
   audio antes de atribuir declaraciones al director.
5. Revisar seed y migraciones en copias aisladas; definir respaldo, despliegue y
   recuperación antes de usar datos reales.
6. Recalcular horas, avance verificable, ruta crítica, holgura y costos con
   evidencia del equipo; validar depreciación y supuestos antes de publicarlos.
7. Validar físicamente el dashboard y acordar con la empresa el alcance y los
   permisos de las funcionalidades administrativas pendientes.

## Dónde está la documentación

El [índice `docs/`](docs/README.md) reúne materiales con distintos estados:

| Carpeta real | Contenido |
| --- | --- |
| [`docs/api/`](docs/api/) | API local y compatibilidad histórica. |
| [`docs/architecture/`](docs/architecture/) | Arquitectura de API y offline-first. |
| [`docs/audit/`](docs/audit/) | Auditorías de ramas, conexiones, BD y endpoints; pueden ser fotografías históricas. |
| [`docs/collaboration/`](docs/collaboration/) | Adaptación de datos y módulos al modelo canónico. |
| [`docs/database/`](docs/database/) | Modelo, migraciones, datos sintéticos e informes de BD. |
| [`docs/environment/`](docs/environment/) | Preparación del entorno y toolchain. |
| [`docs/phases/`](docs/phases/) | Informes de fases anteriores. |
| [`docs/testing/`](docs/testing/) | Guías de pruebas físicas y recuperación offline. |

Si una guía histórica contradice el código o esta integración, verifica su
fecha, el estado del PR y el contrato OpenAPI antes de tomarla como vigente.

## Auditoría de dependencias (consulta de esta revisión)

`npm audit` en frontend reportó ocho paquetes moderados: `minimatch@10.2.6`,
`expo`, `@expo/fingerprint`, y cinco paquetes `@typescript-eslint`
(`eslint-plugin`, `parser`, `type-utils`, `typescript-estree`, `utils`).
Son cadenas transitivas de Expo/fingerprint y herramientas de lint; el aviso
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)
describe consumo excesivo de CPU/memoria ante patrones glob controlados por un
atacante. No se identificó una ruta de patrones de usuario desde la API en la
revisión acotada, pero eso no demuestra ausencia de riesgo en cualquier uso.
`npm audit --omit=dev` aún reporta tres paquetes (`expo`, fingerprint y minimatch)
en el árbol declarado de producción; el backend `--omit=dev` reportó cero.
No se aplicó `npm audit fix`: la reparación propuesta por npm cambia de versión
mayor Expo y `minimatch` corregido 11.0.1 queda fuera de los rangos `^10`
actuales. Revisar actualizaciones compatibles del SDK 57/fingerprint y
TypeScript-ESLint antes de producción; no procesar repositorios o patrones no
confiables en herramientas de construcción mientras persista el aviso.

El cliente acepta HTTPS con dominio válido y HTTP local con IPv4 privada y puerto. Las pruebas automatizadas verifican validación de URL, timeout y Bearer; Expo Web fue reportado funcionando con Render; las pruebas físicas y de persistencia siguen pendientes.

Consulta npm de esta revisión, sin instalar cambios: `expo@57.0.34` declara
`@expo/fingerprint ^0.20.17`, cuya versión 0.20.17 aún declara `minimatch
^10.2.6`; por tanto, ese parche de Expo por sí solo no demuestra resolver el
aviso. `@typescript-eslint/typescript-estree@8.74.0` declara `minimatch
^11.0.1`, opción a evaluar dentro de los rangos del proyecto con pruebas
completas. Ninguna actualización se aplicó ni se afirma que todas las cadenas
dejen de estar afectadas.


## Fase 8: administración y auditoría (en revisión)

La rama de revisión adapta el trabajo de Araceli (`9bcc566`, `90f1faa`, `aa31389`, `46e3fe4`) a la API canónica sin integrar las migraciones ni el sistema de tickets heredados. Incorpora la gestión de colaboradores y una vista de auditoría con sesión, además de invalidar sesiones al cambiar roles y serializar operaciones administrativas.

El backend limita `/admin/audit`: `administrador` consulta el alcance completo; `auditor` obtiene sólo eventos técnicos permitidos, sin identificador de actor, entidad ni detalles. Un colaborador sin permiso recibe 403. El área de TI no concede un rol: el rol `ti` de la rama fuente no existe en el catálogo canónico y no se incorporó. La política empresarial de acceso y retención requiere aprobación.

Las pruebas automáticas de backend y frontend cubren permisos, presentación, contratos y regresiones. La validación PostgreSQL real en una base temporal pasó para filtrado, revocación y concurrencia; la base temporal se eliminó. Backend: 40 PASS y 5 SKIP en suite normal; frontend: 70 PASS. Las pruebas físicas, la revisión de roles empresariales y la validación de Web/nativo en dispositivos siguen pendientes.


**Política de directorio de Fase 8.1:** para cualquier cuenta autenticada, `/directory` y el directorio de `/sync/changes` sólo incluyen identificador interno, nombre, correo corporativo, puesto y área. El correo sólo se muestra si su dominio exacto figura en `FALCON_CORPORATE_EMAIL_DOMAINS`; sin dominios aprobados se devuelve `null`. La clasificación por dominio no verifica por sí sola la propiedad de la cuenta. El número de empleado y el rol propios permanecen en el perfil autenticado; los datos administrativos de terceros se consultan mediante el endpoint administrativo autorizado. La búsqueda pública ya no acepta números de empleado. Una cuenta desactivada desaparece al siguiente snapshot; sin conexión la copia puede estar desactualizada.

La aplicación actualizada elimina la tabla SQLite de directorio heredada al abrir cada cuenta, sin tocar perfil propio, noticias u outbox, y la repuebla en la próxima sincronización. Los directorios de otras cuentas se migran cuando éstas se abren. El contrato anterior es incompatible: actualiza API y aplicaciones juntas; una versión anterior del cliente no está validada contra la nueva respuesta. La política de acceso empresarial al buzón y las pruebas físicas siguen pendientes.


## Fase 11: etiquetas de estado de reportes

La interfaz muestra tres grupos sin cambiar los códigos internos: `RECEIVED` → «Caso abierto»; `UNDER_REVIEW` y `RESOLVED` → «En revisión»; `CLOSED` → «Cerrado». Para `RESOLVED`, el detalle administrativo aclara «Atendido, pendiente de cierre formal». Los cuatro estados siguen disponibles en la actualización administrativa y sus transiciones no se modifican.

El filtro «En revisión» consulta ambos códigos por separado y combina la primera página, los totales y el resumen. El dashboard suma ambos conteos para ese grupo y conserva los cuatro datos recibidos. Con ese filtro, la exportación genera dos PDF separados, uno por código interno, para no alterar el contrato de la API. Las dos consultas no constituyen una instantánea común si los casos cambian simultáneamente; ante duplicados se solicita actualizar. Prueba física de la descarga doble pendiente.

## Fase 12: categorías de reportes

La migración 005 agrega Comedor, Responsabilidad social, Servicios internos, Liderazgo y trato y Condiciones laborales. Conserva las categorías previas y sus referencias históricas. Los reportes nuevos en el frontend actualizado sólo ofrecen categorías nuevas confirmadas por la API; si el catálogo está incompleto, se informa al usuario. La API sigue aceptando los códigos anteriores para clientes existentes. Se debe aplicar 005 antes de distribuir el frontend actualizado en cada entorno; Emiliano confirmó su aplicación en la demo Render el 30 de noviembre de 2026. No se reclasifican reportes. La selección y los PDF en dispositivos físicos siguen pendientes de validación.

## Seguimiento de reportes

Los folios conservan el formato existente. Ante una colisión de su restricción única, el servidor vuelve a intentar la transacción hasta tres veces; otros errores no se convierten en colisiones. Mis casos se consulta por páginas de hasta 50 y se actualiza al recuperar conexión. La respuesta de seguimiento es visible al remitente; no representa un historial de actuaciones.

## Fases 14 y 15: indicadores de reportes

El backend entrega al administrador el total de filas de `quejas`, los conteos por categoría original y los cuatro estados internos; la vista agrupa `UNDER_REVIEW` y `RESOLVED` en «En revisión». La fecha de primera respuesta no existe como dato verificable: se muestra «Sin datos suficientes», sin confundirla con actualización o resolución.

El plazo provisional de 72 horas parte de `creado_en`, cuenta lunes a viernes de 09:00 a 18:00 en `America/Mexico_City` y excluye las fechas configuradas en `FALCON_BUSINESS_HOLIDAYS` como lista separada por comas (`YYYY-MM-DD`). Sin calendario aprobado, la lista queda vacía. Se cuentan casos sin cierre formal, incluido `RESOLVED`; al instante del vencimiento aún están dentro del plazo. No es una medición definitiva de cumplimiento de SLA. Los cálculos de fechas usan un reloj inyectable y las estadísticas no se guardan en SQLite. Pruebas físicas pendientes.

**Pendientes:** el cálculo actual recorre días de forma síncrona y tiene un hallazgo de rendimiento; la optimización aún no está integrada en este HEAD. `compose.yaml`, su variante local y `render.yaml` no transmiten automáticamente `FALCON_BUSINESS_HOLIDAYS` a la API. No hay calendario corporativo confirmado. La fecha de primera respuesta no se registra de forma verificable.

## Estado de fases posteriores

| Fase | Implementado | Evidencia y límites |
| --- | --- | --- |
| 9 | Coordinación offline y protocolo de recuperación | Pruebas automáticas; reapertura, persistencia en teléfono y A/B/C físicas pendientes. |
| 10 | Seed idempotente sintético | Integración PostgreSQL temporal previamente aprobada; no usar datos reales. |
| 11 | Tres etiquetas visibles sobre cuatro estados | Pruebas automáticas; exportación física doble pendiente. |
| 12 | Cinco categorías aditivas, migración 005 | PostgreSQL temporal previamente aprobado; estado de 005 en Render desconocido. |
| 13 | Folios, seguimiento y reconexión | Pruebas automáticas; historial completo y notas internas no implementados; paginación sin instantánea. |
| 14–15 | Dashboard agregado y 72 horas hábiles | PostgreSQL temporal y calendario probados; plazo provisional, rendimiento y pruebas físicas pendientes. |

La integración conserva atribuciones de Ara, Emiliano y Antonio en los commits y en la tabla anterior. La validación automatizada no sustituye pruebas físicas ni confirma el estado de Render.
