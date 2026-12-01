# Expo SDK 57: API Render o Docker local

Guía basada en el instructivo de Emiliano, adaptada al cliente actual de FALCÓN. La URL de Render es un destino de ejemplo solicitado por el equipo; su despliegue y conectividad no se han verificado en esta revisión. La aplicación usa Expo SDK 57. Las pruebas automatizadas no sustituyen las pruebas físicas Android/iOS ni una prueba real de CORS en Web.

## 1. Instalación

Desde la raíz del repositorio, con Node y npm compatibles:

```powershell
Set-Location frontend
npm ci
```

## 2. Elegir API

Render y Docker local son alternativas. Desde `frontend`, crea o edita `.env` local (no lo subas a Git) con una sola dirección:

```ini
EXPO_PUBLIC_API_URL=https://falcon-api-demo.onrender.com
```

Para una API en la PC, sustituye la URL por `http://<IPv4-privada-actual>:3000`, sin corchetes; para Web en la misma PC puede usarse `http://127.0.0.1:3000`. La IP privada debe ser accesible desde el teléfono. La URL no admite rutas, consultas ni credenciales. Las variables `EXPO_PUBLIC_` se incluyen en la aplicación: no coloques secretos. Opcionalmente configura `EXPO_PUBLIC_API_TIMEOUT_MS` entre 1000 y 180000 milisegundos; por defecto HTTPS espera 75000 y HTTP local 5000. No se reintentan automáticamente escrituras; si venció el tiempo, comprueba el resultado antes de volver a enviar.

Como alternativa a editar `.env`, desde `frontend` puedes definir la URL para la sesión PowerShell actual. Para una API local disponible en la red:

```powershell
$env:EXPO_PUBLIC_API_URL = Read-Host 'URL HTTP de la API con IPv4 privada y puerto'
npx expo start -c
```

Escribe la dirección real de la PC cuando se solicite. No uses `127.0.0.1` en el teléfono: apunta al propio teléfono. Para Render, desde `frontend`, el ejemplo solicitado por el equipo es:

```powershell
$env:EXPO_PUBLIC_API_URL = 'https://falcon-api-demo.onrender.com'
npx expo start -c
```

Confirma primero con Emiliano que la dirección y el servicio corresponden a la demo. La URL no es un secreto; nunca pongas contraseñas o JWT en ella.

## 3. Abrir Expo

Desde `frontend`:

```powershell
npx expo start -c
```

Abre el QR con Expo Go compatible con SDK 57 en Android o iOS. La disponibilidad de una versión compatible depende de la plataforma; consulta [Expo Go](https://expo.dev/go). Si la red impide alcanzar Metro, revisa el modo túnel de Expo: el túnel no hace pública la API local. Para Web, desde `frontend`:

```powershell
npx expo start --web
```

Web funciona en línea, sin outbox SQLite offline. Android/iOS mantienen el modo offline existente para operaciones admitidas; su prueba física con esta configuración está pendiente.

En **Android**, abre el QR desde Expo Go compatible. En **iOS**, abre el QR con la cámara y confirma que existe una versión de Expo Go compatible para el dispositivo; la compatibilidad física aún no se ha comprobado. Para detener Metro o Web, vuelve a su consola y pulsa `Ctrl+C`. Si la API es local, deténla por separado con el procedimiento Docker indicado abajo.

## 4. Alternativa: Docker con PostgreSQL local

Desde la raíz, prepara en la sesión PowerShell `FALCON_DOCKER_DB_PASSWORD`, `FALCON_DOCKER_JWT_SECRET` y `FALCON_LOCAL_DB_PASSWORD` mediante entrada oculta según la [guía de demostración](README_DEMO_FALCON.md#modo-opcional-api-docker-con-postgresql-existente). El primer valor es exigido por Compose aunque no se use en este modo. PostgreSQL debe ser accesible desde Docker mediante `host.docker.internal:5432`; consulta al responsable si no lo es. No cambies la configuración de red de PostgreSQL sin autorización.

```powershell
docker compose -f compose.yaml -f compose.local-postgres.yaml up -d --no-deps api
docker compose -f compose.yaml -f compose.local-postgres.yaml ps
curl.exe -i http://127.0.0.1:3000/health
docker compose -f compose.yaml -f compose.local-postgres.yaml logs --tail 100 api
```

Se espera HTTP 200 en `/health`. No se ejecutan migraciones ni seed automáticamente sobre `falcon_db`. Al terminar, desde la raíz y con las mismas variables en la sesión, detén sólo la API:

```powershell
docker compose -f compose.yaml -f compose.local-postgres.yaml stop api
```

`stop` conserva los volúmenes. Para el modo con PostgreSQL aislado consulta la [guía Docker](README_DEMO_FALCON.md#etapa-7-docker-local-y-render-preparación). Render utiliza `backend/Dockerfile`, no Docker Compose.

## 5. Problemas frecuentes

1. **API sin conexión:** comprueba `/health` desde el dispositivo, la dirección y la red; no expongas PostgreSQL.
2. **URL inválida:** usa HTTPS con dominio válido o HTTP con IPv4 privada y puerto, sin credenciales ni rutas.
3. **Render tarda en despertar:** el plan gratuito puede suspenderse y tardar alrededor de un minuto en responder; espera y reintenta manualmente. Consulta [límites actuales](https://render.com/docs/free).
4. **CORS en Web:** el responsable debe permitir el origen exacto de Expo Web en la configuración del backend; revisa la consola del navegador. No desactives CORS indiscriminadamente.
5. **JWT expirado:** cierra sesión y vuelve a iniciar sesión; no compartas tokens.
6. **Caché de Expo:** reinicia con `npx expo start -c` desde `frontend` después de cambiar `.env`.
7. **Redes distintas:** para la API local, teléfono y PC deben poder comunicarse; el túnel Metro no soluciona la conectividad a la API.
8. **API disponible, migraciones pendientes:** `/health` no garantiza el catálogo actualizado. Coordina con Emiliano la aplicación autorizada de 005 en Render y verifica `/health/db` y el catálogo; no ejecutes migraciones por tu cuenta.

Los endpoints HTTPS, CORS y la descarga PDF requieren validación en el servicio y dispositivos reales. La guía de [Render](README_RENDER_FALCON.md) describe su configuración y limitaciones.
