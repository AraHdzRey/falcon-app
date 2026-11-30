/** Domains are explicit: unclassified email addresses are never published. */
export const corporateEmailDomains = (raw = process.env.FALCON_CORPORATE_EMAIL_DOMAINS ?? ''): string[] => {
  const values = raw.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const valid = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
  return values.every((value) => valid.test(value)) ? [...new Set(values)] : [];
};

export const publicCorporateEmail = (email: string | null, domains: readonly string[]): string | null => {
  if (typeof email !== 'string') return null;
  const parts = email.trim().split('@');
  if (parts.length !== 2 || !parts[0] || !domains.includes(parts[1]!.toLowerCase())) return null;
  return email.trim();
};
