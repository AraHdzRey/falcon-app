export interface SeedCollaborator {
  employeeNumber: string;
  name: string;
  email: string;
  position: string;
  area: string;
  role: string;
}

const names = [
  'Daniel Vega Torres',
  'Mariana López Ruiz',
  'Carlos Méndez Soto',
  'Fernanda Pérez Mora',
  'Ricardo Luna Castro',
  'Andrea Salgado Reyes',
  'Miguel Torres Luna',
  'Laura Méndez Ortiz',
  'Jorge Navarro Gil',
  'Sofía Campos Vera',
  'Emilio Rojas Peña',
  'Valeria Cruz Solís',
  'Hugo Serrano Paz',
  'Natalia Fuentes Mar',
  'Iván Romero Cid',
  'Paula Silva Neri',
  'Óscar Cabrera Luz',
  'Diana Ponce Valle',
  'Mateo Lara Rey',
  'Elena Vázquez Ríos',
] as const;

const roleSequence = [
  'administrador',
  'colaborador',
  'capital_humano',
  'responsable_quejas',
  'editor_noticias',
  'auditor',
] as const;

const departments = [
  ['Tecnologías de Información', 'Analista de soporte'],
  ['Operaciones', 'Coordinador de operaciones'],
  ['Capital Humano', 'Analista de desarrollo humano'],
  ['Calidad', 'Especialista de mejora continua'],
  ['Comunicación', 'Editor de comunicación interna'],
  ['Administración', 'Analista administrativo'],
] as const;

export const seedCollaborators: SeedCollaborator[] = names.map((name, index) => {
  const number = String(index + 1).padStart(3, '0');
  return {
    employeeNumber: `TI${number}`,
    name,
    email: `ti${number}@example.test`,
    position: departments[index % departments.length]![1],
    area: departments[index % departments.length]![0],
    role: roleSequence[index % roleSequence.length]!,
  };
});

export const seedRoles = [
  ['colaborador', 'Colaborador activo'],
  ['capital_humano', 'Capital Humano'],
  ['responsable_quejas', 'Responsable de quejas'],
  ['editor_noticias', 'Editor de noticias'],
  ['administrador', 'Administrador técnico'],
  ['auditor', 'Auditor autorizado'],
] as const;

export const seedComplaintCategories = [
  ['AMBIENTE_LABORAL', 'Ambiente laboral'],
  ['PROCESOS', 'Procesos'],
  ['INFRAESTRUCTURA', 'Infraestructura'],
  ['SEGURIDAD', 'Seguridad'],
  ['OTRO', 'Otro'],
] as const;

export const seedComplaintTypes = [
  'QUEJA',
  'SUGERENCIA',
  'INCIDENCIA',
] as const;

export const seedComplaintSeverities = [
  'BAJA',
  'MEDIA',
  'ALTA',
  'CRITICA',
] as const;

export const seedComplaintStatuses = [
  ['RECEIVED', 'Recibida', 1],
  ['UNDER_REVIEW', 'En revisión', 2],
  ['RESOLVED', 'Resuelta', 3],
  ['CLOSED', 'Cerrada', 4],
] as const;

const folios = [
  'FLC-7K2M-9Q4R', 'FLC-B8X3-P6T1', 'FLC-M4N7-C2V9', 'FLC-Q9D2-L5W8',
  'FLC-H3R6-Z8K1', 'FLC-T5Y9-G2N7', 'FLC-C7P4-X1M6', 'FLC-V2L8-R9D3',
  'FLC-N6W1-K4Q8', 'FLC-X8G5-T3P2', 'FLC-D1M9-V7L4', 'FLC-R4Q2-H6Y8',
  'FLC-P9T7-C5N1', 'FLC-K2V6-W8G4', 'FLC-Y5L3-D9R7', 'FLC-G8N4-Q1X5',
  'FLC-L7C2-M6T9', 'FLC-W3P8-K5V1', 'FLC-Z6R1-H4D8', 'FLC-M9X5-G2Q7',
] as const;

const complaintExamples = [
  ['Mejorar señalización de áreas comunes', 'Se propone actualizar la señalización de acceso para facilitar la orientación.'],
  ['Revisión de flujo de solicitudes', 'Se sugiere aclarar los pasos del procedimiento interno y sus tiempos.'],
  ['Mantenimiento preventivo de una sala', 'Se solicita revisar la iluminación de un espacio de reuniones.'],
  ['Recordatorio sobre equipo de seguridad', 'Se propone reforzar la comunicación sobre el uso de equipo de protección.'],
  ['Sugerencia para comunicación interna', 'Se propone publicar un calendario de avisos generales para el equipo.'],
] as const;

export const seedComplaints = folios.map((folio, index) => {
  const status = seedComplaintStatuses[index % seedComplaintStatuses.length]![0];
  const type = seedComplaintTypes[index % seedComplaintTypes.length]!;
  const reportedSeverity =
    seedComplaintSeverities[index % seedComplaintSeverities.length]!;
  const severity =
    index % 5 === 0
      ? seedComplaintSeverities[(index + 1) % seedComplaintSeverities.length]!
      : reportedSeverity;
  const resolved = ['RESOLVED', 'CLOSED'].includes(status);
  return {
    id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    folio,
    type,
    category: seedComplaintCategories[index % seedComplaintCategories.length]![0],
    reportedSeverity,
    severity,
    status,
    employeeNumber: `TI${String((index % 20) + 1).padStart(3, '0')}`,
    anonymous: false as const,
    subject: `${complaintExamples[index % complaintExamples.length]![0]} — ejemplo ${index + 1}`,
    description: `Caso ficticio: ${complaintExamples[index % complaintExamples.length]![1]}`,
    followUpNote: resolved
      ? `Seguimiento sintético registrado para el folio ${folio}.`
      : null,
    createdAt: `2026-01-${String(index + 1).padStart(2, '0')}T12:00:00.000Z`,
    resolvedAt: resolved
      ? `2026-02-${String(index + 1).padStart(2, '0')}T12:00:00.000Z`
      : null,
  };
});

const newsExamples = [
  ['Calendario de capacitación interna', 'Consulta las actividades de aprendizaje previstas para el equipo.'],
  ['Jornada de mantenimiento preventivo', 'Se informa una revisión programada de los espacios de trabajo.'],
  ['Actualización de procesos internos', 'El equipo de calidad comparte una guía de mejora continua.'],
  ['Bienvenida a nuevas personas colaboradoras', 'Presentamos recursos de orientación para la incorporación al equipo.'],
  ['Recordatorio de seguridad', 'Revisa las recomendaciones generales para trabajar de manera segura.'],
  ['Encuentro de propuestas de mejora', 'Se invita a compartir ideas para simplificar procesos cotidianos.'],
  ['Directorio de contactos internos', 'Consulta el directorio para ubicar a tus compañeros por área.'],
  ['Actividades de bienestar', 'Capital Humano comparte actividades internas de bienestar.'],
  ['Aviso anterior de capacitación', 'Publicación ficticia retirada para validar sincronización.'],
  ['Aviso anterior de mantenimiento', 'Publicación ficticia retirada para validar bajas lógicas.'],
] as const;

export const seedNews = newsExamples.map(([title, body], index) => ({
  id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  title,
  body: `Ejemplo ficticio: ${body}`,
  active: index < 8,
  version: index + 1,
  createdAt: `2026-03-${String(index + 1).padStart(2, '0')}T12:00:00.000Z`,
}));

const auditEventTypes = [
  'LOGIN_SUCCESS',
  'USER_CREATED',
  'ROLE_CHANGED',
  'NEWS_PUBLISHED',
  'COMPLAINT_STATUS_CHANGED',
] as const;

export const seedAuditEvents = Array.from({ length: 15 }, (_, index) => {
  const complaint = seedComplaints[index % seedComplaints.length]!;
  const complaintEvent = index % 5 === 4;
  return {
    id: `30000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    event: auditEventTypes[index % auditEventTypes.length]!,
    actorEmployeeNumber: `TI${String((index % 20) + 1).padStart(3, '0')}`,
    entity: complaintEvent ? 'complaint' : 'synthetic_fixture',
    entityId: complaintEvent ? complaint.id : `fixture-${index + 1}`,
    details: complaintEvent
      ? {
          status: complaint.status,
          severity: complaint.severity,
          synthetic: true,
        }
      : { synthetic: true },
    createdAt: `2026-04-${String(index + 1).padStart(2, '0')}T12:00:00.000Z`,
  };
});
