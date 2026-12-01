# Proyecto FALCÓN

FALCÓN es una demostración académica de comunicación interna con directorio, perfiles, Noticias, reportes identificados y panel administrativo. No es una implementación empresarial productiva. Consulta la rama oficial antes de preparar una demo.

## Funciones y arquitectura

- Sesión JWT, permisos y cierre de sesión; directorio y perfiles.
- Noticias con búsqueda, gestión editorial y retiro; FALCÓN te escucha con reportes identificados, seguimiento y PDF autenticado.
- Dashboard para el rol administrador y métricas agregadas; pertenecer a TI no otorga acceso al buzón por sí sola.
- Android/iOS: SQLite, SecureStore y outbox para operaciones admitidas. Web: API en línea, sesión temporal y sin outbox offline.

Tres capas: **Expo/React Native SDK 57 → API Express/TypeScript → PostgreSQL**. Expo nunca se conecta directamente a PostgreSQL. Node 24 y npm 11 son los rangos declarados por ambos proyectos.

## Instalación rápida

1. En PowerShell, desde la carpeta donde quieras crear el repositorio:

   ```powershell
   git clone https://github.com/AraHdzRey/falcon-app.git
   Set-Location falcon-app
   git switch integration/falcon-unified-api
   ```

   Si ya existe el directorio, entra en él y revisa `git status` antes de cambiar de rama.
2. Desde la raíz `falcon-app`, instala las dependencias:

   ```powershell
   npm --prefix backend ci
   npm --prefix frontend ci
   ```

3. Elige [Docker aislado, PostgreSQL local o Expo](README_DEMO_FALCON.md); prepara secretos localmente y sigue esa guía antes de ejecutar migraciones o seeds. No incluyas secretos en Git. Render tiene una base independiente y pasos propios.

## Documentación

- [Expo SDK 57, Render y Docker local](INSTRUCTIVO_EXPO_RENDER.md): instalación y conexión del cliente.
- [Guía del equipo](README_EQUIPO_FALCON.md): organización, arquitectura y colaboración.
- [Guía de demostración y Docker](README_DEMO_FALCON.md): preparación local y modalidades Docker.
- [Integración, pruebas y pendientes](README_INTEGRACION_FALCON.md): fases, atribuciones y evidencia.
- [Guía de Render](README_RENDER_FALCON.md): configuración propuesta y limitaciones de despliegue.
- [Manual técnico](docs/MANUAL_TECNICO_FALCON.md): componentes, contratos, permisos y operación.
- [Manual de usuario](docs/MANUAL_USUARIO_FALCON.md): uso de pantallas según el rol.
- [Índice de toda la documentación](docs/README.md): mapa de guías vigentes e históricas.

Swagger y OpenAPI están disponibles en `/docs` y `/openapi.json` cuando la API está activa. Pruebas físicas Android/iOS y A/B/C, conectividad HTTPS real y validación real de Render siguen pendientes.
