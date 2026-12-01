export type ComplaintTab = 'bandeja' | 'nuevo' | 'mis-casos';

export function complaintNavigation(role: string): { initial: ComplaintTab; tabs: ComplaintTab[] } {
  return role === 'administrador'
    ? { initial: 'bandeja', tabs: ['bandeja', 'nuevo', 'mis-casos'] }
    : { initial: 'nuevo', tabs: ['nuevo', 'mis-casos'] };
}
