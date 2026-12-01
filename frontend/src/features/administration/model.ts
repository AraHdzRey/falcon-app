export type PilotRole = 'colaborador' | 'capital_humano' | 'responsable_quejas' | 'editor_noticias' | 'administrador' | 'director' | 'auditor';

export interface AdminCollaborator {
  id: number;
  employeeNumber: string;
  name: string;
  email: string | null;
  position: string | null;
  area: string | null;
  active: boolean;
  userActive: boolean;
  role: string;
  updatedAt: string;
}

export interface AdminCollaboratorsPage {
  items: AdminCollaborator[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CollaboratorForm {
  name: string;
  email: string;
  position: string;
  area: string;
  role: string;
}

export interface CreateCollaboratorForm extends CollaboratorForm {
  employeeNumber: string;
  temporaryPassword: string;
}

export interface CollaboratorPayload {
  name: string;
  email: string | null;
  position: string | null;
  area: string | null;
  role: string;
}

export interface CreateCollaboratorPayload extends CollaboratorPayload {
  employeeNumber: string;
  temporaryPassword: string;
}

export const PILOT_ROLES: readonly {
  label: string;
  value: PilotRole;
}[] = [
  { label: 'Usuario', value: 'colaborador' },
  { label: 'Administrador', value: 'administrador' },
  { label: 'Capital Humano', value: 'capital_humano' },
  { label: 'Responsable de quejas', value: 'responsable_quejas' },
  { label: 'Editor de noticias', value: 'editor_noticias' },
  { label: 'Dirección', value: 'director' },
  { label: 'Administrador Técnico (TI)', value: 'auditor' },
];

const ROLE_DISPLAY_LABELS: Readonly<Record<string, string>> = {
  colaborador: 'Colaborador',
  administrador: 'Administrador',
  capital_humano: 'Capital Humano',
  responsable_quejas: 'Responsable de quejas',
  editor_noticias: 'Editor de noticias',
  director: 'Dirección',
  auditor: 'Administrador Técnico (TI)',
};

export const formatRoleLabel = (role: string): string =>
  Object.prototype.hasOwnProperty.call(ROLE_DISPLAY_LABELS, role)
    ? ROLE_DISPLAY_LABELS[role]!
    : role.replace(/_/g, ' ');

const ALL_ROLES = new Set([
  'colaborador',
  'capital_humano',
  'responsable_quejas',
  'editor_noticias',
  'administrador',
  'director',
  'auditor',
]);

const optionalText = (
  value: string,
  limit: number,
  field: string,
): string | null => {
  const normalized = value.trim();

  if (normalized.length > limit) {
    throw new Error(`${field} supera el máximo de ${limit} caracteres.`);
  }

  return normalized || null;
};

export const validateCollaboratorForm = (
  input: CollaboratorForm,
): CollaboratorPayload => {
  const name = input.name.trim();

  if (name.length < 1 || name.length > 160) {
    throw new Error('El nombre debe tener entre 1 y 160 caracteres.');
  }

  if (!ALL_ROLES.has(input.role)) {
    throw new Error('El rol seleccionado no es válido.');
  }

  const email = optionalText(input.email, 254, 'El correo');

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('El correo no tiene un formato válido.');
  }

  return {
    name,
    email,
    position: optionalText(input.position, 120, 'El puesto'),
    area: optionalText(input.area, 120, 'El área'),
    role: input.role,
  };
};

export const validateCreateCollaboratorForm = (
  input: CreateCollaboratorForm,
): CreateCollaboratorPayload => {
  const base = validateCollaboratorForm(input);

  if (!canChoosePilotRole(base.role)) {
    throw new Error(
      'Para nuevas cuentas selecciona un rol válido del catálogo.',
    );
  }
  const employeeNumber = input.employeeNumber.trim().toUpperCase();

  if (employeeNumber.length < 1 || employeeNumber.length > 50) {
    throw new Error(
      'El número de empleado debe tener entre 1 y 50 caracteres.',
    );
  }

  if (
    input.temporaryPassword.length < 12 ||
    input.temporaryPassword.length > 128
  ) {
    throw new Error(
      'La contraseña temporal debe tener entre 12 y 128 caracteres.',
    );
  }

  return {
    ...base,
    employeeNumber,
    temporaryPassword: input.temporaryPassword,
  };
};

export const isValidCollaboratorId = (id: number): boolean =>
  Number.isSafeInteger(id) && id > 0;

export const canChoosePilotRole = (role: string): role is PilotRole =>
  PILOT_ROLES.some((item) => item.value === role);