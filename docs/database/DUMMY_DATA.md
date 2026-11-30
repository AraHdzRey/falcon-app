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

El seed de PostgreSQL aislado de Docker es otro procedimiento, limitado a su base demo vacía; consulta [la guía de demostración](../../README_DEMO_FALCON.md). La prueba automatizada de esta fase crea una base local temporal con nombre autorizado, aplica 001–004, ejecuta el seed dos veces, comprueba referencias y conservación, y elimina esa base sólo si pasa. No modifica `falcon_db` ni `falcon_test` de esta computadora.
