const bearer = [{ bearerAuth: [] }];

const errorResponse = {
  description: 'Error de solicitud',
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/Error' },
    },
  },
};

const pageParameters = [
  { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
  { in: 'query', name: 'pageSize', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
];

const publicDirectoryEntry = {
  type: 'object', additionalProperties: false,
  required: ['id', 'name', 'email', 'position', 'area'],
  properties: {
    id: { type: 'integer' }, name: { type: 'string' },
    email: { type: ['string', 'null'] }, position: { type: ['string', 'null'] },
    area: { type: ['string', 'null'] },
  },
};

const count = { type: 'integer', minimum: 0 };
const dashboardSummary = {
  type: 'object', required: ['news', 'complaints', 'directory'], properties: {
    news: { type: 'object', required: ['published', 'retired'], properties: { published: count, retired: count } },
    directory: { type: 'object', required: ['active'], properties: { active: count } },
    complaints: { type: 'object', required: ['total', 'categories', 'byArea', 'responseTime', 'businessDeadline', 'open', 'inProgress', 'resolved', 'closed', 'severity'], properties: {
      total: count,
      categories: { type: 'array', items: { type: 'object', required: ['code', 'name', 'count'], properties: { code: { type: 'string' }, name: { type: 'string' }, count } } },
      byArea: { type: 'array', items: { type: 'object', required: ['area', 'total', 'active', 'highOrCritical'], properties: { area: { type: 'string' }, total: count, active: count, highOrCritical: count } } },
      responseTime: { type: 'object', required: ['averageMinutes', 'sampleSize', 'definition'], properties: { averageMinutes: { type: 'null' }, sampleSize: count, definition: { type: 'string' } } },
      businessDeadline: { type: 'object', description: 'Provisional; no es cumplimiento definitivo de SLA. Incluye casos no cerrados.', required: ['provisional', 'active', 'overdue', 'within', 'nextDueAt', 'asOf'], properties: {
        provisional: { type: 'boolean', const: true }, active: count, overdue: count, within: count,
        nextDueAt: { type: ['string', 'null'], format: 'date-time' }, asOf: { type: 'string', format: 'date-time' },
      } },
      open: count, inProgress: count, resolved: count, closed: count,
      severity: { type: 'object', required: ['low', 'medium', 'high', 'critical', 'unclassified'], properties: {
        low: count, medium: count, high: count, critical: count, unclassified: count,
      } },
    } },
  },
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'FALCÓN Unified Local API',
    version: '1.1.0',
    description:
      'API modular única para autenticación, directorio, noticias, quejas, auditoría y sincronización offline-first.',
  },
  servers: [{ url: 'http://127.0.0.1:3000', description: 'Host local' }],
  tags: [
    { name: 'Health' },
    { name: 'Authentication' },
    { name: 'Directory' },
    { name: 'Administration' },
    { name: 'News' },
    { name: 'Complaints' },
    { name: 'Audit' },
    { name: 'Synchronization' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: {
        type: 'object',
        required: ['status', 'message'],
        properties: {
          status: { type: 'string', const: 'error' },
          message: { type: 'string' },
        },
      },
      Login: {
        type: 'object',
        required: ['employeeId', 'password'],
        properties: {
          employeeId: { type: 'string', example: 'TI001' },
          password: { type: 'string', format: 'password', writeOnly: true },
        },
      },
      CollaboratorCreate: {
        type: 'object',
        required: ['employeeNumber', 'name', 'role', 'temporaryPassword'],
        properties: {
          employeeNumber: { type: 'string', example: 'TI021' },
          name: { type: 'string', example: 'Colaborador sintético' },
          email: { type: ['string', 'null'], example: 'ti021@example.test' },
          position: { type: ['string', 'null'], example: 'Analista' },
          area: { type: ['string', 'null'], example: 'TI' },
          role: { type: 'string', example: 'colaborador' },
          temporaryPassword: { type: 'string', format: 'password', writeOnly: true },
        },
      },
      CollaboratorUpdate: {
        type: 'object',
        required: ['name', 'role'],
        properties: {
          name: { type: 'string', example: 'Colaborador sintético' },
          email: { type: ['string', 'null'], example: 'ti021@example.test' },
          position: { type: ['string', 'null'], example: 'Analista' },
          area: { type: ['string', 'null'], example: 'TI' },
          role: { type: 'string', example: 'colaborador' },
        },
      },
      NewsInput: {
        type: 'object',
        required: ['title', 'body'],
        properties: {
          title: { type: 'string', example: 'Aviso sintético' },
          body: { type: 'string', example: 'Contenido ficticio para pruebas locales.' },
        },
      },
      ComplaintInput: {
        type: 'object',
        required: ['type', 'categoryCode', 'severity', 'subject', 'description'],
        properties: {
          type: {
            type: 'string',
            enum: ['QUEJA', 'SUGERENCIA', 'INCIDENCIA'],
            example: 'QUEJA',
          },
          categoryCode: { type: 'string', example: 'PROCESOS' },
          severity: {
            type: 'string',
            enum: ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'],
            example: 'MEDIA',
          },
          subject: { type: 'string', example: 'Caso sintético' },
          description: {
            type: 'string',
            example: 'Descripción ficticia del caso en Falcón te escucha.',
          },
        },
      },
      ComplaintStatusUpdate: {
        type: 'object',
        properties: {
          statusCode: {
            type: 'string',
            enum: ['RECEIVED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'],
            example: 'UNDER_REVIEW',
          },
          severity: {
            type: 'string',
            enum: ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'],
            example: 'ALTA',
          },
          followUpNote: {
            type: ['string', 'null'],
            maxLength: 2000,
            example: 'Caso en revisión por Administración.',
          },
        },
      },
      ComplaintCategoryCreate: {
        type: 'object',
        required: ['code', 'name'],
        properties: {
          code: { type: 'string', pattern: '^[A-Z][A-Z0-9_]{1,39}$', example: 'SEGURIDAD_HIGIENE' },
          name: { type: 'string', minLength: 1, maxLength: 120, example: 'Seguridad e higiene' },
        },
      },
      ComplaintCategoryUpdate: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120, example: 'Seguridad e higiene laboral' },
          active: { type: 'boolean', example: true },
        },
      },
    },
  },
  paths: {
    '/health': { get: { tags: ['Health'], summary: 'Estado de la API', responses: { '200': { description: 'API disponible' } } } },
    '/health/db': { get: { tags: ['Health'], summary: 'Estado de PostgreSQL', responses: { '200': { description: 'falcon_db disponible' }, '503': errorResponse } } },
    '/auth/login': { post: { tags: ['Authentication'], summary: 'Inicia sesión con ID de empleado', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Login' } } } }, responses: { '200': { description: 'JWT y perfil público' }, '401': errorResponse, '429': errorResponse } } },
    '/auth/me': { get: { tags: ['Authentication'], summary: 'Identidad y sesión', security: bearer, responses: { '200': { description: 'Identidad autenticada' }, '401': errorResponse } } },
    '/auth/logout': { post: { tags: ['Authentication'], summary: 'Revoca tokens mediante token_version', security: bearer, responses: { '200': { description: 'Sesión revocada' }, '401': errorResponse } } },
    '/admin/ping': { get: { tags: ['Administration'], summary: 'Comprueba autorización administrativa', security: bearer, responses: { '200': { description: 'Administrador autorizado' }, '403': errorResponse } } },
    '/directory': { get: { tags: ['Directory'], summary: 'Directorio de cuentas activas: id, nombre, correo corporativo, puesto y área', security: bearer, parameters: [{ in: 'query', name: 'search', schema: { type: 'string' } }, { in: 'query', name: 'area', schema: { type: 'string' } }], responses: { '200': { description: 'Directorio público interno', content: { 'application/json': { schema: { type: 'object', required: ['status', 'items', 'total'], properties: { status: { type: 'string', const: 'ok' }, items: { type: 'array', items: publicDirectoryEntry }, total: count } } } } }, '401': errorResponse } } },
    '/profile/me': { get: { tags: ['Directory'], summary: 'Perfil funcional del colaborador', security: bearer, responses: { '200': { description: 'Perfil funcional' }, '401': errorResponse } } },
    '/admin/dashboard': { get: { tags: ['Administration'], summary: 'Indicadores agregados para administrador', security: bearer, responses: { '200': { description: 'Conteos agregados sin registros individuales', content: { 'application/json': { schema: { type: 'object', required: ['status', 'summary'], properties: { status: { type: 'string', const: 'ok' }, summary: dashboardSummary } } } } }, '401': errorResponse, '403': errorResponse } } },
    '/admin/collaborators': {
      get: { tags: ['Administration'], summary: 'Lista colaboradores con paginación', security: bearer, parameters: pageParameters, responses: { '200': { description: 'Lista administrativa' }, '403': errorResponse } },
      post: { tags: ['Administration'], summary: 'Crea colaborador y cuenta canónica', security: bearer, requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CollaboratorCreate' } } } }, responses: { '201': { description: 'Colaborador creado' }, '403': errorResponse, '409': errorResponse } },
    },
    '/admin/collaborators/{id}': { put: { tags: ['Administration'], summary: 'Actualiza colaborador y rol principal', security: bearer, parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'integer' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CollaboratorUpdate' } } } }, responses: { '200': { description: 'Colaborador actualizado' }, '403': errorResponse, '404': errorResponse } } },
    '/admin/collaborators/{id}/deactivate': { patch: { tags: ['Administration'], summary: 'Desactiva colaborador y revoca tokens', security: bearer, parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'Colaborador desactivado' }, '409': errorResponse } } },
    '/admin/collaborators/{id}/reactivate': { patch: { tags: ['Administration'], summary: 'Reactiva colaborador', security: bearer, parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'Colaborador reactivado' }, '404': errorResponse } } },
    '/news': {
      get: { tags: ['News'], summary: 'Lista noticias activas', security: bearer, parameters: [{ in: 'query', name: 'search', schema: { type: 'string', minLength: 1, maxLength: 120 } }], responses: { '200': { description: 'Noticias' }, '400': errorResponse, '401': errorResponse } },
      post: { tags: ['News'], summary: 'Publica noticia y avanza versión de sincronización', security: bearer, requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/NewsInput' } } } }, responses: { '201': { description: 'Noticia publicada' }, '403': errorResponse } },
    },
    '/news/{id}': {
      get: { tags: ['News'], summary: 'Consulta una noticia', security: bearer, parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Noticia' }, '404': errorResponse } },
      patch: { tags: ['News'], summary: 'Actualiza noticia y avanza versión de sincronización', security: bearer, parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/NewsInput' } } } }, responses: { '200': { description: 'Noticia actualizada' }, '403': errorResponse, '404': errorResponse } },
    },
    '/news/{id}/deactivate': {
      patch: { tags: ['News'], summary: 'Retira (baja lógica) una noticia y avanza versión de sincronización', security: bearer, parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Noticia retirada' }, '400': errorResponse, '401': errorResponse, '403': errorResponse, '404': errorResponse } },
    },
    '/complaint-categories': {
      get: {
        tags: ['Complaints'],
        summary: 'Lista categorías activas de Falcón te escucha',
        security: bearer,
        responses: {
          '200': { description: 'Catálogo de categorías activas' },
          '401': errorResponse,
        },
      },
    },
    '/complaints': {
      post: {
        tags: ['Complaints'],
        summary: 'Registra un caso identificado en Falcón te escucha',
        description:
          'Requiere sesión autenticada Bearer. Todos los casos son identificados y clasifican tipo, categoría y gravedad.',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ComplaintInput' },
            },
          },
        },
        responses: {
          '201': { description: 'Resumen del caso creado con folio, gravedad y estado' },
          '400': errorResponse,
          '401': errorResponse,
          '409': errorResponse,
        },
      },
    },
    '/complaints/mine': {
      get: {
        tags: ['Complaints'],
        summary: 'Lista paginada de casos propios del colaborador autenticado',
        security: bearer,
        parameters: pageParameters,
        responses: {
          '200': { description: 'Mis casos registrados en Falcón te escucha' },
          '400': errorResponse,
          '401': errorResponse,
        },
      },
    },
    '/complaints/track/{folio}': {
      get: {
        tags: ['Complaints'],
        summary: 'Seguimiento confidencial por folio (solo remitente o administrador)',
        security: bearer,
        parameters: [
          {
            in: 'path',
            name: 'folio',
            required: true,
            schema: { type: 'string', example: 'FLC-ABCD-1234' },
          },
        ],
        responses: {
          '200': { description: 'Estado, gravedad, nota de seguimiento y fechas del caso' },
          '400': errorResponse,
          '401': errorResponse,
          '404': errorResponse,
        },
      },
    },
    '/admin/complaints': {
      get: {
        tags: ['Complaints'],
        summary: 'Lista administrativa de casos (exclusivo rol administrador) con filtros y resumen',
        security: bearer,
        parameters: [
          ...pageParameters,
          {
            in: 'query',
            name: 'status',
            schema: {
              type: 'string',
              enum: ['RECEIVED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'],
            },
          },
          {
            in: 'query',
            name: 'severity',
            schema: {
              type: 'string',
              enum: ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'],
            },
          },
          {
            in: 'query',
            name: 'type',
            schema: {
              type: 'string',
              enum: ['QUEJA', 'SUGERENCIA', 'INCIDENCIA'],
            },
          },
          { in: 'query', name: 'category', schema: { type: 'string' } },
          { in: 'query', name: 'from', schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'to', schema: { type: 'string', format: 'date-time' } },
        ],
        responses: {
          '200': { description: 'Casos paginados y resumen por gravedad y estado' },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
        },
      },
    },
    '/admin/complaints/report.pdf': {
      get: {
        tags: ['Complaints'],
        summary:
          'Exporta reporte PDF consolidado de casos filtrados (administrador autenticado)',
        security: bearer,
        parameters: [
          {
            in: 'query',
            name: 'status',
            schema: {
              type: 'string',
              enum: ['RECEIVED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'],
            },
          },
          {
            in: 'query',
            name: 'severity',
            schema: {
              type: 'string',
              enum: ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'],
            },
          },
          {
            in: 'query',
            name: 'type',
            schema: {
              type: 'string',
              enum: ['QUEJA', 'SUGERENCIA', 'INCIDENCIA'],
            },
          },
          { in: 'query', name: 'category', schema: { type: 'string' } },
          { in: 'query', name: 'from', schema: { type: 'string', format: 'date-time' } },
          { in: 'query', name: 'to', schema: { type: 'string', format: 'date-time' } },
        ],
        responses: {
          '200': {
            description: 'Documento PDF consolidado de Falcón te escucha',
            content: {
              'application/pdf': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
        },
      },
    },
    '/admin/complaints/{id}/report.pdf': {
      get: {
        tags: ['Complaints'],
        summary:
          'Exporta ficha PDF confidencial de un caso individual (administrador autenticado)',
        security: bearer,
        parameters: [
          {
            in: 'path',
            name: 'id',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': {
            description: 'Ficha PDF confidencial del caso',
            content: {
              'application/pdf': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
          '404': errorResponse,
        },
      },
    },
    '/admin/complaints/{id}': {
      get: {
        tags: ['Complaints'],
        summary: 'Detalle administrativo de caso (exclusivo rol administrador)',
        security: bearer,
        parameters: [
          {
            in: 'path',
            name: 'id',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: {
          '200': { description: 'Detalle completo del caso y remitente' },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
          '404': errorResponse,
        },
      },
    },
    '/admin/complaints/{id}/status': {
      patch: {
        tags: ['Complaints'],
        summary:
          'Actualiza estado, reclasifica gravedad o agrega nota de seguimiento (exclusivo rol administrador)',
        security: bearer,
        parameters: [
          {
            in: 'path',
            name: 'id',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ComplaintStatusUpdate' },
            },
          },
        },
        responses: {
          '200': { description: 'Caso actualizado y auditado' },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
          '404': errorResponse,
          '409': errorResponse,
        },
      },
    },
    '/admin/complaint-categories': {
      get: {
        tags: ['Administration'],
        summary: 'Lista todas las categorías de quejas (activas e inactivas) para TI o administrador',
        security: bearer,
        responses: {
          '200': { description: 'Catálogo completo de categorías' },
          '401': errorResponse,
          '403': errorResponse,
        },
      },
      post: {
        tags: ['Administration'],
        summary: 'Crea una nueva categoría activa en caliente (exclusivo Administrador Técnico TI)',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ComplaintCategoryCreate' } },
          },
        },
        responses: {
          '201': { description: 'Categoría creada y auditada' },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
          '409': errorResponse,
        },
      },
    },
    '/admin/complaint-categories/{id}': {
      patch: {
        tags: ['Administration'],
        summary: 'Actualiza nombre o activa/desactiva una categoría (exclusivo Administrador Técnico TI)',
        security: bearer,
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ComplaintCategoryUpdate' } },
          },
        },
        responses: {
          '200': { description: 'Categoría actualizada y auditada' },
          '400': errorResponse,
          '401': errorResponse,
          '403': errorResponse,
          '404': errorResponse,
        },
      },
    },
    '/admin/audit': { get: { tags: ['Audit'], summary: 'Bitácora completa para administrador; eventos técnicos y de catálogos para Administrador Técnico (TI)', security: bearer, parameters: pageParameters, responses: { '200': { description: 'Eventos sin secretos' }, '403': errorResponse } } },
    '/sync/changes': { get: { tags: ['Synchronization'], summary: 'Obtiene cambios desde versión central', security: bearer, parameters: [{ in: 'query', name: 'sinceVersion', schema: { type: 'integer', minimum: 0, default: 0 } }], responses: { '200': { description: 'Perfil propio, directorio público sin números de empleado ni roles ajenos, noticias activas y removedNewsIds retiradas desde sinceVersion' }, '401': errorResponse } } },
    '/sync/operations': { post: { tags: ['Synchronization'], summary: 'Aplica outbox idempotente de noticias', security: bearer, responses: { '200': { description: 'Resultados applied, duplicate o conflict' }, '403': errorResponse } } },
  },
} as const;
