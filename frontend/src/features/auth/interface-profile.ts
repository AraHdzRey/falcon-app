export type InterfaceProfile = 'usuario' | 'administrador' | 'ti';

export const resolveInterfaceProfile = (
  role: string,
): InterfaceProfile => {
  if (role === 'administrador') return 'administrador';
  if (role === 'ti') return 'ti';
  return 'usuario';
};

export const canOpenAdministration = (role: string): boolean =>
  role === 'administrador';

export const canOpenTechnicalSupport = (role: string): boolean =>
  role === 'ti';