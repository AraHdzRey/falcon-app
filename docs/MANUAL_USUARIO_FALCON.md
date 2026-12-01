# Manual de usuario FALCÓN

[Índice principal](../README.md) · [Demo y Docker](../README_DEMO_FALCON.md) · [Render](../README_RENDER_FALCON.md)

**Versión:** etapas 1–7 y fases 9–15 en la rama canónica. Es una demostración académica; las pruebas físicas Android/iOS, persistencia y A/B/C siguen pendientes. Para instalar el entorno consulte la [guía de demo](../README_DEMO_FALCON.md).

## Acceso y navegación

1. Abra la aplicación y escriba su ID de empleado y contraseña proporcionados por el equipo autorizado.
2. Pulse **Iniciar sesión online**. Se necesita conexión para validar la sesión.
3. Use Inicio, Directorio, Noticias, su cuenta y los accesos visibles para su perfil. En Web la sesión existe sólo en memoria: al recargar deberá autenticarse de nuevo.

## Colaborador

1. En **Inicio**, abra **Mi perfil** para consultar su información; regrese con el control de Inicio.
2. Abra **Directorio**, busque por nombre o área y seleccione un colaborador para consultar su perfil público. El correo puede estar oculto según la configuración autorizada.
3. Abra **Noticias**, escriba un término de búsqueda si lo necesita y seleccione una tarjeta para leer su detalle.
4. Con conexión activa, abra **Falcón te escucha** y pulse **Nuevo reporte**. Elija tipo, categoría y gravedad, escriba asunto y descripción y envíelo. El remitente procede de su sesión; los nuevos reportes no son anónimos.
5. Guarde el folio mostrado. Entre en **Mis casos** para consultar sus reportes; utilice la búsqueda por folio para ver el seguimiento permitido. La API restringe la consulta a sus propios casos.

## Editor de Noticias y administrador autorizado

El editor autorizado y el administrador pueden crear, editar y retirar Noticias mediante las opciones del módulo; la API comprueba el rol. En Android/iOS la creación admitida puede quedar en outbox cuando no hay conexión; en Web requiere conexión y no se guarda una cola offline.

1. Abra **Noticias** y utilice la opción para crear una noticia; escriba título y contenido y pulse **Publicar**.
2. Para modificar una noticia, abra su detalle, pulse **Editar**, cambie los datos y elija **Guardar cambios**. La opción de retirar está disponible para los roles editoriales autorizados.

El administrador autorizado dispone de un dashboard con indicadores agregados y accesos a Noticias, buzón, directorio y perfil. En Falcón te escucha puede crear sus propios reportes o abrir la bandeja general, filtrar, seleccionar un caso, actualizar estado y gravedad oficial y registrar notas permitidas. El rol se asigna expresamente: pertenecer a TI no abre automáticamente la bandeja.

Para exportar, pulse **Exportar PDF** en la bandeja o **Descargar ficha PDF** en un caso. La API comprueba sesión y permisos vigentes. En Web se descarga en el navegador; en iOS/Android se abre la hoja de compartir con un archivo temporal. No comparta PDF confidenciales con destinatarios no autorizados.

Para gestionar reportes, abra **Falcón te escucha → Bandeja general**, aplique los filtros necesarios y seleccione un caso. En el detalle actualice el estado, la gravedad oficial o la respuesta visible y guarde los cambios. El administrador también dispone de **Nuevo reporte** y **Mis casos** para sus propios reportes.

## Conexión, errores y salida

- Android/iOS pueden mostrar datos previamente sincronizados y operaciones pendientes según el módulo. Web funciona en línea y no conserva una cola SQLite offline.
- Si la sesión expiró o aparece 401, inicie sesión de nuevo; si aparece 403, solicite al responsable revisar su rol. No comparta la contraseña ni el token.
- Si no carga la información, compruebe conexión y que la API esté disponible; consulte al equipo técnico. Un fallo de red no demuestra que la contraseña sea incorrecta.
- Cierre sesión desde su cuenta al terminar. En Web se borra la sesión en memoria; en dispositivos compartidos cierre además el navegador.

La atención, clasificación, escalamiento y protección de colaboradores requieren acuerdos empresariales; la interfaz no sustituye esos procedimientos.


## Administración y auditoría

1. Con una cuenta administradora, entra en **Más → Administrar colaboradores** para consultar, crear, editar, desactivar o reactivar cuentas. Confirma los cambios de rol; una sesión afectada deberá iniciar nuevamente.
2. Un administrador o auditor puede entrar en **Más → Auditoría**. El auditor ve sólo eventos técnicos sin identidades ni detalles privados. Trabajar en TI no concede acceso por sí mismo.
3. Ambas pantallas requieren conexión. Si la sesión expira o se revocan permisos, vuelve a iniciar sesión o consulta al responsable. La prueba física de estas pantallas sigue pendiente.


## Estados de los reportes

El buzón muestra «Caso abierto», «En revisión» y «Cerrado». Un caso atendido puede seguir «En revisión» mientras está pendiente su cierre formal. La administración puede distinguirlo en el detalle. El filtro «En revisión» reúne tanto los casos en análisis como los atendidos pendientes de cierre. Al exportarlo, se generan dos PDF separados; revisa ambos documentos.

## Mis casos y seguimiento

En FALCÓN te escucha, abre **Mis casos** para consultar tus reportes y su respuesta visible. Si hay más de 50, utiliza Anterior y Siguiente. Al recuperar la conexión se actualiza la lista; también puedes pulsar Recargar. El seguimiento por folio solo muestra tus propios reportes.


Para instalar Expo SDK 57 y elegir Render o Docker local, consulta el [instructivo de Expo y Render](../INSTRUCTIVO_EXPO_RENDER.md). Expo Web fue reportado funcionando con Render; las pruebas físicas Android/iOS y la persistencia siguen pendientes.

En el panel administrativo, el total y las categorías resumen los reportes existentes. «En revisión» incluye casos atendidos pendientes de cierre formal. La primera respuesta muestra «Sin datos suficientes» cuando no se registró su fecha. El plazo de 72 horas es provisional: cuenta lunes a viernes de 09:00 a 18:00 en Ciudad de México, sin festivos hasta que se configure el calendario aprobado. No representa cumplimiento definitivo de un SLA.

Para usar el dashboard, inicie sesión como administrador y abra Inicio. Puede actualizar indicadores y usar los accesos a Noticias, Falcón te escucha, Directorio y Mi perfil. Si falta conexión o la sesión expiró, siga el aviso mostrado y vuelva a intentar cuando corresponda.
