# FALCÓN en Render: guía de preparación

Render es una plataforma que puede construir y ejecutar servicios conectados a GitHub. Para FALCÓN, `render.yaml` propone un servicio web gratuito con `backend/Dockerfile` y una PostgreSQL demo independiente. Render **no ejecuta Docker Compose**. El estado real de un servicio existente no se ha verificado en esta revisión; inicialización, proxy, TLS interno y despliegue completo siguen pendientes de validación. No uses datos reales.

## 1. Revisar antes de crear recursos

1. Consulta planes y límites en [Render Free](https://render.com/docs/free) y precios en la cuenta. El servicio gratuito se suspende tras 15 minutos sin tráfico; el disco del servicio es efímero. PostgreSQL gratuito tiene 1 GB, caduca a los 30 días y tiene un periodo de gracia de 14 días antes de borrarse. Las cuotas pueden cambiar o generar cargos: verifica antes de aceptar.
2. Confirma autorización, repositorio y rama en Render. El blueprint **no define `branch`**: Render utiliza la rama del blueprint cuando el servicio usa el mismo repositorio; comprueba **Settings → Branch** y **Auto-Deploy** del servicio existente. Antes se indicó `integration/falcon-next`, pero no hay verificación actual del panel. Un push a la rama configurada puede desplegar automáticamente. [Ramas y despliegue automático](https://render.com/docs/deploys).
3. Confirma que el código de la rama elegida contiene `render.yaml` y `backend/Dockerfile`. En Render, conecta GitHub y utiliza **New → Blueprint**, selecciona repositorio y rama, revisa el plan y recursos antes de confirmar. No crees recursos sólo para validar esta guía.

## 2. Variables de la API

En el panel del servicio, sin publicar valores:

| Variable | Configuración |
| --- | --- |
| `NODE_ENV` | `production`, definida en el blueprint. |
| `HOST` | `0.0.0.0`, definida en el blueprint. |
| `PORT` | Render la proporciona; la API usa 3000 si no está definida. |
| `DATABASE_URL` | URL **interna** de la PostgreSQL demo, vinculada por el blueprint; no incluye parámetros de consulta en la API. |
| `JWT_SECRET` | Se introduce como secreto en Render; mínimo 64 caracteres. |
| `CORS_ORIGINS` | Orígenes web autorizados, separados por comas; no incluye rutas. |
| `DB_SSL_MODE` | El blueprint usa `disable`: la conexión interna **no está cifrada**. `verify-full` exige una cadena de certificados confiable para Node; no se ha validado en Render. |
| `FALCON_RENDER_PROXY` | `1` en el blueprint; la hipótesis de un proxy debe probarse en Render antes de exponer la demo. |
| `FALCON_BUSINESS_HOLIDAYS` | Variable que lee el backend: fechas `YYYY-MM-DD` separadas por comas. El blueprint actual no la configura ni transmite automáticamente. Sin calendario aprobado el indicador sigue provisional. |

No subas archivos `.env`, URL con credenciales, contraseñas ni tokens. La base `falcon_render_demo` es distinta de `falcon_db` local. La plantilla bloquea inicialmente el acceso externo con `ipAllowList: []`.

## 3. Inicializar una base demo nueva

**Pendiente de prueba en Render real.** La inicialización escribe datos. Procede sólo con autorización y una base vacía llamada exactamente `falcon_render_demo`; no uses producción, `falcon_db` ni `falcon_test`. El plan gratuito no ofrece shell ni trabajos puntuales. En Networking, autoriza temporalmente sólo tu IP pública con máscara `/32`; al terminar elimina esa regla. No abras el acceso a todo Internet.

1. Desde la raíz del repositorio, instala y compila el backend:

   ```powershell
   Set-Location backend
   npm ci
   npm run build
   ```

2. Desde `backend`, ejecuta el inicializador y responde en la consola local:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\initialize-render-demo.ps1
   ```

   Pide host externo exacto, URL externa completa oculta, contraseña sintética y confirmación `AUTORIZAR_DEMO`. Verifica hostname, certificado TLS, identidad y base vacía; aplica 001–005 y datos sintéticos en una transacción, y verifica conteos. Esta inserción demo ocurre solo al ejecutar expresamente el inicializador; el arranque del servicio no ejecuta migraciones ni seed. Si falla, detente; no difundas la URL. Para nuevos cambios posteriores usa migraciones incrementales revisadas: este inicializador **no** se debe repetir sobre una base con tablas. No hay un procedimiento de actualización remota posterior validado todavía.
3. En Render, retira inmediatamente la regla temporal y comprueba que el acceso externo quede restringido. No se requiere abrir PostgreSQL local.

### Actualización de una base existente

El inicializador anterior exige una base vacía y **no** es un actualizador incremental. Coordina con Emiliano la comprobación del servicio y de la migración 005, la identidad de la base, un respaldo recuperable y el acceso TLS. Si 005 falta, primero hay que preparar y probar en una copia aislada un procedimiento que aplique únicamente esa migración y registre el resultado de manera transaccional. No hay un comando incremental remoto validado para copiar y pegar en este repositorio; no ejecutes el inicializador sobre una base existente. Tras una operación autorizada, verificar el catálogo y retirar el acceso externo temporal.

## 4. Comprobar el servicio

1. Consulta **Deploys** y **Logs** en el panel; no compartas secretos. El estado del servicio en esta revisión no está confirmado.
2. Copia la URL HTTPS pública desde Render y abre en el navegador sus rutas `/health`, `/health/db`, `/docs` y `/openapi.json`. Los dos health deben responder 200; `/health/db` fallará si la base no está preparada o no conecta.
3. Expo admite HTTPS mediante `EXPO_PUBLIC_API_URL`; sigue el [instructivo Expo y Render](INSTRUCTIVO_EXPO_RENDER.md). La conectividad real y CORS deben verificarse en el servicio. Mantén Expo SDK 57 y coordina la aplicación de 005 con Emiliano.

## 5. Problemas frecuentes

- **Arranque lento:** el plan gratuito puede estar despertando; revisa Deploys y Logs.
- **`/health/db` falla:** comprueba base demo, `DATABASE_URL`, red y estado de inicialización sin mostrar credenciales.
- **Inicializador rechaza destino:** verifica nombre, host externo exacto, certificado y que la base esté vacía. No desactives TLS para forzarlo.
- **Navegador bloquea CORS:** configura exclusivamente el origen autorizado en `CORS_ORIGINS` y verifica de nuevo.
- **Expo rechaza la URL:** usa HTTPS con dominio válido, sin credenciales ni rutas; revisa el instructivo Expo.
- **Cifrado interno/proxy:** `DB_SSL_MODE=disable` no cifra; la seguridad del proxy y del límite de login requiere pruebas reales antes de exponer el servicio.

Consulta [demo local](README_DEMO_FALCON.md), [manual técnico](docs/MANUAL_TECNICO_FALCON.md) y [estado de integración](README_INTEGRACION_FALCON.md).
