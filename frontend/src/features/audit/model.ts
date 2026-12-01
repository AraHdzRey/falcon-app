const eventLabels: Readonly<Record<string, string>> = {
  ADMIN_LOGIN: 'Inicio de sesión administrativo',
  COLLABORATOR_CREATED: 'Colaborador registrado',
  COLLABORATOR_UPDATED: 'Colaborador actualizado',
  COLLABORATOR_DEACTIVATED: 'Colaborador desactivado',
  COLLABORATOR_REACTIVATED: 'Colaborador reactivado',
  ROLE_CHANGED: 'Cambio de rol',
  NEWS_PUBLISHED: 'Noticia publicada',
  NEWS_UPDATED: 'Noticia actualizada',
  NEWS_DEACTIVATED: 'Noticia retirada',
  COMPLAINT_CATEGORY_CREATED: 'Categoría de reporte creada',
  COMPLAINT_CATEGORY_UPDATED: 'Categoría de reporte actualizada',
};

const entityLabels: Readonly<Record<string, string>> = {
  session: 'Sesiones',
  collaborator: 'Colaboradores',
  news: 'Noticias',
  categoria_queja: 'Catálogo de Falcón te escucha',
};

export const formatAuditEvent = (event: string): string =>
  Object.prototype.hasOwnProperty.call(eventLabels, event)
    ? eventLabels[event]!
    : 'Evento no clasificado';

export const formatAuditEntity = (entity: string): string =>
  Object.prototype.hasOwnProperty.call(entityLabels, entity)
    ? entityLabels[entity]!
    : 'Módulo no clasificado';

export const formatAuditDate = (value: string): string => {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return 'Fecha no disponible';
  }

  const pad = (number: number): string =>
    String(number).padStart(2, '0');

  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();

  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  return `${day}/${month}/${year} · ${hours}:${minutes}:${seconds}`;
};
