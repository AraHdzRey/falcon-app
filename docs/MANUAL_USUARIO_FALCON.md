# Manual de usuario FALCÓN

[Índice principal](../README.md) · [Demo y Docker](../README_DEMO_FALCON.md) · [Render](../README_RENDER_FALCON.md)

**Versión:** integración etapas 1–7. Este manual describe pantallas existentes; las pruebas físicas Android/iOS y A/B/C siguen pendientes. Para instalar el entorno consulte la [guía de demo](../README_DEMO_FALCON.md).

## Acceso y navegación

1. Abra la aplicación y escriba su ID de empleado y contraseña proporcionados por el equipo autorizado.
2. Pulse **Iniciar sesión online**. Se necesita conexión para validar la sesión.
3. Use Inicio, Directorio, Noticias, su cuenta y los accesos visibles para su perfil. En Web la sesión existe sólo en memoria: al recargar deberá autenticarse de nuevo.

## Colaborador

- **Directorio:** abra Directorio, busque por nombre o área y seleccione un colaborador para ver su perfil público. Desde su cuenta acceda a su propio perfil.
- **Noticias:** abra Noticias, consulte la lista, busque por texto y seleccione una noticia para ver su detalle.
- **Falcón te escucha:** abra el módulo y seleccione **Nuevo reporte**. Elija tipo, categoría y gravedad; escriba asunto y descripción y envíelo. El remitente se obtiene de la sesión: no se aceptan nuevos reportes anónimos. Guarde el folio mostrado.
- En **Mis casos** consulte sus reportes y el seguimiento permitido; la búsqueda por folio está sujeta a autorización. Otros colaboradores no deben acceder a sus casos.

## Editor de Noticias y administrador autorizado

El editor autorizado y el administrador pueden crear, editar y retirar Noticias mediante las opciones del módulo; la API comprueba el rol. En Android/iOS la creación admitida puede quedar en outbox cuando no hay conexión; en Web requiere conexión y no se guarda una cola offline.

El administrador autorizado dispone de un dashboard con indicadores agregados y accesos a Noticias, buzón, directorio y perfil. En Falcón te escucha puede crear sus propios reportes o abrir la bandeja general, filtrar, seleccionar un caso, actualizar estado y gravedad oficial y registrar notas permitidas. El rol se asigna expresamente: pertenecer a TI no abre automáticamente la bandeja.

Para exportar, pulse **Exportar PDF** en la bandeja o **Descargar ficha PDF** en un caso. La API comprueba sesión y permisos vigentes. En Web se descarga en el navegador; en iOS/Android se abre la hoja de compartir con un archivo temporal. No comparta PDF confidenciales con destinatarios no autorizados.

## Conexión, errores y salida

- Android/iOS pueden mostrar datos previamente sincronizados y operaciones pendientes según el módulo. Web funciona en línea y no conserva una cola SQLite offline.
- Si la sesión expiró o aparece 401, inicie sesión de nuevo; si aparece 403, solicite al responsable revisar su rol. No comparta la contraseña ni el token.
- Si no carga la información, compruebe conexión y que la API esté disponible; consulte al equipo técnico. Un fallo de red no demuestra que la contraseña sea incorrecta.
- Cierre sesión desde su cuenta al terminar. En Web se borra la sesión en memoria; en dispositivos compartidos cierre además el navegador.

La atención, clasificación, escalamiento y protección de colaboradores requieren acuerdos empresariales; la interfaz no sustituye esos procedimientos.


## Administración y auditoría (propuesta de Fase 8)

1. Con una cuenta administradora, entra en **Más → Administrar colaboradores** para consultar, crear, editar, desactivar o reactivar cuentas. Confirma los cambios de rol; una sesión afectada deberá iniciar nuevamente.
2. Un administrador o auditor puede entrar en **Más → Auditoría**. El auditor ve sólo eventos técnicos sin identidades ni detalles privados. Trabajar en TI no concede acceso por sí mismo.
3. Ambas pantallas requieren conexión. Si la sesión expira o se revocan permisos, vuelve a iniciar sesión o consulta al responsable. La prueba física de estas pantallas sigue pendiente.


## Estados de los reportes

El buzón muestra «Caso abierto», «En revisión» y «Cerrado». Un caso atendido puede seguir «En revisión» mientras está pendiente su cierre formal. La administración puede distinguirlo en el detalle. El filtro «En revisión» reúne tanto los casos en análisis como los atendidos pendientes de cierre. Al exportarlo, se generan dos PDF separados; revisa ambos documentos.

## Mis casos y seguimiento

En FALCÓN te escucha, abre **Mis casos** para consultar tus reportes y su respuesta visible. Si hay más de 50, utiliza Anterior y Siguiente. Al recuperar la conexión se actualiza la lista; también puedes pulsar Recargar. El seguimiento por folio solo muestra tus propios reportes.


Para instalar Expo SDK 57 y elegir Render o Docker local, consulta el [instructivo de Expo y Render](../INSTRUCTIVO_EXPO_RENDER.md). La conexión real con Render y las pruebas físicas Android/iOS siguen pendientes.

En el panel administrativo, el total y las categorías resumen los reportes existentes. «En revisión» incluye casos atendidos pendientes de cierre formal. La primera respuesta muestra «Sin datos suficientes» cuando no se registró su fecha. El plazo de 72 horas es provisional: cuenta lunes a viernes de 09:00 a 18:00 en Ciudad de México, sin festivos hasta que se configure el calendario aprobado. No representa cumplimiento definitivo de un SLA.
