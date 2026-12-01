export const canManageCollaborators = (role: string): boolean => role === 'administrador';
export const canViewAudit = (role: string): boolean => role === 'auditor' || role === 'administrador';
export const canAccessTechnicalPanel = (role: string): boolean => role === 'auditor';
export const canManageTechnicalCatalogs = (role: string): boolean => role === 'auditor';
