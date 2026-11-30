export const canManageCollaborators = (role: string): boolean => role === 'administrador';
export const canViewAudit = (role: string): boolean => role === 'auditor' || role === 'administrador';
