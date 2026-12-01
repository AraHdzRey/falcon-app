# FALCÓN — Expo SDK 57 con Render (copiar y pegar)

Esta es la forma **más rápida** de abrir FALCÓN. La API y PostgreSQL ya están en Render: **no hace falta levantar Docker, PostgreSQL ni el backend** en tu computadora.

**Demo del equipo:** <https://falcon-api-demo.onrender.com/health>. Emiliano confirmó el servicio en `integration/falcon-unified-api` y la aplicación de las migraciones **001–005** a `falcon_render_demo` el 30 de noviembre de 2026. La prueba en Web fue reportada como funcional; las pruebas físicas Android/iOS y la persistencia de cierre/reapertura aún son pendientes de equipo.

**Requisitos:** Git, Node.js 24 y npm 11, PowerShell en Windows y acceso al repositorio. Para celular, una versión de Expo Go compatible con **SDK 57** (ver [Expo Go](https://expo.dev/go)).

## 1. Preparar el repositorio

Si **no** lo descargaste todavía, abre PowerShell en la carpeta donde lo quieras guardar y copia:

```powershell
git clone https://github.com/AraHdzRey/falcon-app.git
Set-Location falcon-app
```

Si **ya** tienes el repositorio, simplemente abre PowerShell **dentro de su carpeta principal**. Antes de cambiar de rama, comprueba que no tienes cambios sin guardar:

```powershell
git status --short
```

Si aparecen archivos modificados, consérvalos y consulta al equipo antes de cambiar de rama. No los borres.

## 2. Ejecutar Expo Web (navegador)

**Copia el bloque completo desde la carpeta principal `falcon-app`:**

```powershell
git switch integration/falcon-unified-api
git pull --ff-only origin integration/falcon-unified-api
Set-Location frontend
npm ci
$env:EXPO_PUBLIC_API_URL = 'https://falcon-api-demo.onrender.com'
npx expo start --web --clear
```

Se abrirá el navegador, normalmente en `http://localhost:8081`. Inicia sesión con una cuenta demo y la contraseña que **Emiliano comparta por canal privado**. No pongas contraseñas ni JWT en los comandos o en Git.

## 3. Ejecutar Expo Go (Android / iPhone)

**Alternativa al paso 2.** Cierra el proceso Web con `Ctrl+C`, vuelve a la carpeta principal del repositorio y copia:

```powershell
git switch integration/falcon-unified-api
git pull --ff-only origin integration/falcon-unified-api
Set-Location frontend
npm ci
$env:EXPO_PUBLIC_API_URL = 'https://falcon-api-demo.onrender.com'
npx expo start --clear
```

Escanea el QR con Expo Go compatible (Android) o con la cámara/Expo Go (iOS). Teléfono y laptop deben poder comunicarse para cargar Metro; **la API sí está en Internet**, no en tu computadora. Si la red impide acceder a Metro, consulta la opción de túnel de Expo; el túnel no resuelve conexiones con una API local inaccesible.

## 4. Comprobar que Render está activo

Abre en tu navegador:

- [API: salud](https://falcon-api-demo.onrender.com/health)
- [API: conexión con PostgreSQL](https://falcon-api-demo.onrender.com/health/db)
- [Documentación de la API](https://falcon-api-demo.onrender.com/docs)

En el plan gratuito, la primera petición puede tardar alrededor de un minuto al despertar el servicio. El cliente espera por defecto **75 segundos para HTTPS** y **5 segundos para HTTP local**; `EXPO_PUBLIC_API_TIMEOUT_MS` permite configurar de 1000 a 180000 ms si hace falta. Si una operación de escritura expira, **comprueba antes si se guardó**: no la repitas a ciegas.

## 5. Pruebas rápidas con el equipo

1. `TI001` (administrador): dashboard, directorio y bandeja de reportes.
2. `TI005` (editor): crear, editar y retirar una noticia ficticia.
3. `TI002` (colaborador): consultar Noticias, enviar un reporte identificado y seguir su folio.
4. Cierra y vuelve a abrir la app; verifica que los cambios siguen disponibles. **Esta prueba de persistencia (Fase 9) sigue pendiente de validación formal.**
5. `TI006` (auditor): únicamente los eventos y campos técnicos autorizados por la API, sin acceso general a datos confidenciales de quejas.

Los datos son **sintéticos**. Web funciona **en línea**, sin SQLite/outbox offline, y la sesión se pierde al recargar. Android/iOS mantienen su flujo offline para las operaciones admitidas; aún requieren pruebas físicas. La descarga PDF requiere JWT y permisos; el flujo Web usa un archivo temporal. El backend valida los roles aunque no se muestre un botón.

## 6. Problemas frecuentes

| Problema | Qué hacer |
| --- | --- |
| La API tarda o parece desconectada | Abre `/health`, espera que Render despierte y reintenta. |
| URL inválida | Verifica `EXPO_PUBLIC_API_URL`: HTTPS con dominio, sin rutas, credenciales ni barra final. |
| El navegador indica CORS | Pide a Emiliano comprobar que `CORS_ORIGINS` incluya el origen exacto de Expo Web (habitualmente `http://localhost:8081`). No desactives CORS. |
| Expo usa la dirección anterior | Detén Metro con `Ctrl+C` y vuelve a iniciarlo con `--clear`. |
| No carga el QR en el teléfono | Confirma Expo Go compatible con SDK 57 y la red entre laptop y teléfono. |
| 401 / sesión vencida | Inicia sesión de nuevo; no compartas JWT. |

## 7. ¿Y si quiero Docker local?

Render y Docker local son **alternativas**. Para Docker y PostgreSQL en tu PC sigue la [guía de demo y Docker](README_DEMO_FALCON.md). Esa modalidad requiere configuración y credenciales locales; **no ejecutes migraciones ni seed** sobre `falcon_db` o `falcon_test` sin autorización. Render usa `backend/Dockerfile`, no Docker Compose.

Más información: [README principal](README.md) · [Guía Render](README_RENDER_FALCON.md) · [Manual técnico](docs/MANUAL_TECNICO_FALCON.md) · [Manual de usuario](docs/MANUAL_USUARIO_FALCON.md).
