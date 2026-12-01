# Datos sintéticos de FALCÓN — Fase 10

Estos datos son ficticios y están destinados exclusivamente a una base de desarrollo aislada. Los nombres son ejemplos inventados y no provienen de datos empresariales; cualquier coincidencia sería casual. Los correos terminan en `example.test`. No uses este seed sobre datos empresariales.

## Contenido

- 20 colaboradores y cuentas sintéticas `TI001`–`TI020`, con áreas y puestos de ejemplo.
- `TI001`: administrador; `TI005`: editor de Noticias. Los demás perfiles usan los roles canónicos existentes.
- 20 reportes identificados con categorías, gravedad y estados variados; no se crean reportes anónimos nuevos.
- 10 noticias ficticias (8 activas y 2 retiradas) y 15 eventos de auditoría sintéticos.
- Identificadores y folios estables; los correos no se publican en el directorio salvo configuración de dominios expresamente aprobada.

## Preparar una base aislada

1. Trabaja en una instalación PostgreSQL separada y una base de desarrollo desechable y autorizada. La configuración habitual acepta `falcon_db` o `falcon_test`; **comprueba que la base elegida pertenece al entorno aislado**, no a una instalación existente con información ajena. No uses producción ni la base de Render.
2. Desde la raíz del repositorio, instala el backend:

   ```powershell
   Set-Location backend
   npm ci
   ```

3. En `backend`, configura localmente la conexión a la base aislada y un `JWT_SECRET` de al menos 64 caracteres siguiendo `backend/.env.example`. No publiques secretos. Con la base correcta y vacía, aplica las migraciones existentes:

   ```powershell
   npm run db:migrate
   ```

4. Todavía en `backend`, introduce en la consola una contraseña sintética de 12 a 128 caracteres. El código de ejemplo no imprime ni guarda esa contraseña:

   ```powershell
   $seedSecret = Read-Host 'Contraseña para cuentas sintéticas nuevas' -AsSecureString
   $seedPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seedSecret)
   try {
     $env:DEMO_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($seedPointer)
     npm run db:seed
   } finally {
     Remove-Item Env:DEMO_PASSWORD -ErrorAction SilentlyContinue
     [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($seedPointer)
     $seedSecret.Dispose()
   }
   ```

5. Desde `backend`, verifica los datos:

   ```powershell
   npm run db:verify
   ```

## Repetición y límites

Una segunda ejecución no duplica ni sobrescribe los fixtures existentes. No restablece contraseñas, roles, sesiones ni noticias retiradas. La contraseña indicada sólo se aplica a cuentas creadas durante esa ejecución: si ya existe `TI001`, su contraseña anterior permanece. Para obtener de nuevo el conjunto inicial, prepara otra base vacía autorizada; no ejecutes `db:reset` sobre una base existente.

Si un número `TI001`–`TI020` ya pertenece a otro correo, el seed se detiene y revierte su transacción. Una coincidencia de correo por sí sola no identifica inequívocamente un fixture: evita cualquier base que pueda contener personas reales. La inserción de noticias usa la versión central de sincronización y no reactiva noticias existentes.

El seed de PostgreSQL aislado de Docker es otro procedimiento, limitado a su base demo vacía; consulta [la guía de demostración](../../README_DEMO_FALCON.md). La prueba automatizada de esta fase crea una base local temporal con nombre autorizado, aplica 001–005, ejecuta el seed dos veces, comprueba referencias y conservación, y elimina esa base sólo si pasa. No modifica `falcon_db` ni `falcon_test` de esta computadora.

## Contenido actualizado y compatibilidad

Contenido sintético adaptado de los archivos de Emiliano. Los números TI, roles, folios e identificadores de Fase 10 se conservan; los puestos «Líder de Área» y «Contable» no otorgan permisos. El rol auditor solo accede a los datos autorizados y redactados por la API. En las cuentas nuevas TI001 es administrador, TI005 editor y TI006 auditor; TI002 y TI008 son colaboradores. Las cuentas existentes conservan su contraseña, roles y sesiones.

Los 20 reportes nuevos usan las cinco categorías de la migración 005 y conservan remitentes, estados internos, gravedad y folios. La nota es una respuesta visible, no una nota interna ni un historial de actuaciones. Al repetir el seed no se reclasifican reportes existentes. La migración 005 debe haberse aplicado explícitamente antes del seed; si no están activas las cinco categorías, el seed aborta.

Las diez URL de `synthetic-content.json` son referencias de imágenes de Unsplash: respondieron HTTP 200 con tipo `image/jpeg` durante la revisión. La tabla canónica de noticias no tiene columnas para imágenes ni resumen; esos campos no se guardan ni se muestran por este seed. Los enlaces pueden dejar de funcionar. Consulta la [licencia de Unsplash](https://unsplash.com/license): permite usos comerciales y no comerciales, prohíbe vender imágenes sin modificación significativa y recopilar imágenes para un servicio competidor; atribuir al fotógrafo es recomendable. Revisa derechos adicionales y condiciones de cada imagen antes de su uso público.

Los 15 registros son eventos de auditoría sintéticos; se descartan título, calendario, fechas de eventos corporativos, sede, modalidad y área organizadora del adjunto. No se incorpora un calendario. Las noticias nuevas conservan los autores identificados por el adjunto; las noticias existentes no se actualizan.
