# Proyecto FALCÓN

FALCÓN es una demostración académica de comunicación interna con directorio, perfiles, Noticias, reportes identificados y panel administrativo. No es una implementación empresarial productiva. Consulta la rama oficial antes de preparar una demo.

## Funciones y arquitectura

- Sesión JWT, permisos y cierre de sesión; directorio y perfiles.
- Noticias con búsqueda, gestión editorial y retiro; FALCÓN te escucha con reportes identificados, seguimiento y PDF autenticado.
- Dashboard para el rol administrador y métricas agregadas; pertenecer a TI no otorga acceso al buzón por sí sola.
- Android/iOS: SQLite, SecureStore y outbox para operaciones admitidas. Web: API en línea, sesión temporal y sin outbox offline.

Tres capas: **Expo/React Native SDK 57 → API Express/TypeScript → PostgreSQL**. Expo nunca se conecta directamente a PostgreSQL. Node 24 y npm 11 son los rangos declarados por ambos proyectos.

## Inicio rápido: Expo con Render (sin Docker)

La API de demostración está activa en [Render](https://falcon-api-demo.onrender.com/health), con PostgreSQL y migraciones 001–005 verificadas por Emiliano. **No necesitas iniciar Docker ni la base local.** Con Git, Node.js 24 y npm 11, abre PowerShell en la carpeta donde quieras descargar FALCÓN y copia:

```powershell
git clone https://github.com/AraHdzRey/falcon-app.git
Set-Location falcon-app
git switch integration/falcon-unified-api
Set-Location frontend
npm ci
$env:EXPO_PUBLIC_API_URL = 'https://falcon-api-demo.onrender.com'
npx expo start --web --clear
```

Si ya tienes el repositorio, **no lo clones otra vez**: revisa `git status --short`, entra a `integration/falcon-unified-api`, ejecuta `git pull --ff-only origin integration/falcon-unified-api` y sigue el [instructivo Expo completo](INSTRUCTIVO_EXPO_RENDER.md). Para Android/iOS usa `npx expo start --clear` en lugar del último comando y Expo Go compatible con SDK 57.

Para levantar la API mediante **Docker local** o usar una base PostgreSQL separada, sigue la [guía Docker](README_DEMO_FALCON.md). La demo de Render no utiliza Compose. No subas secretos al repositorio.
## Documentación

- [Expo SDK 57, Render y Docker local](INSTRUCTIVO_EXPO_RENDER.md): instalación y conexión del cliente.
- [Guía del equipo](README_EQUIPO_FALCON.md): organización, arquitectura y colaboración.
- [Guía de demostración y Docker](README_DEMO_FALCON.md): preparación local y modalidades Docker.
- [Integración, pruebas y pendientes](README_INTEGRACION_FALCON.md): fases, atribuciones y evidencia.
- [Guía de Render](README_RENDER_FALCON.md): configuración propuesta y limitaciones de despliegue.
- [Manual técnico](docs/MANUAL_TECNICO_FALCON.md): componentes, contratos, permisos y operación.
- [Manual de usuario](docs/MANUAL_USUARIO_FALCON.md): uso de pantallas según el rol.
- [Índice de toda la documentación](docs/README.md): mapa de guías vigentes e históricas.

Swagger y OpenAPI están disponibles en `/docs` y `/openapi.json` cuando la API está activa. La conectividad Expo Web a Render fue reportada como funcional; siguen pendientes las pruebas físicas Android/iOS, la persistencia (Fase 9) y A/B/C. La demo académica no equivale a producción empresarial.
