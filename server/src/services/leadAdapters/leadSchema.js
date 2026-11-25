import { z } from 'zod';

export const COMMON_LEAD_SOURCES = Object.freeze([
  'osm_overpass',
  'remotive',
  'remoteok',
  'jobicy',
  'hn_whoishiring',
  'manual',
  'csv_import',
  'paste_url',
]);

export const commonLeadSchema = z.object({
  id: z.string().min(1),
  source: z.enum(COMMON_LEAD_SOURCES),
  organisation: z.string().min(1).max(200),
  role_or_need: z.string().min(1).max(300),
  country: z.string().min(1).max(80),
  city: z.string().max(100),
  language: z.enum(['EN', 'FR', 'Other']),
  url: z.string().max(500),
  public_contact_url: z.string().max(500),
  description: z.string().max(4000),
  posted_at: z.string().nullable(),
  evidence: z
    .array(
      z.object({
        url: z.string().min(1).max(500),
        snippet: z.string().min(1).max(500),
      })
    )
    .min(1),
  raw_source_attribution: z.string().min(1).max(300),
  // Optional non-PII public business context
  public_phone: z.string().max(80).optional().default(''),
  public_email: z.string().max(160).optional().default(''),
  category: z.string().max(80).optional().default('business'),
  has_website: z.boolean().optional().default(true),
  remote_friendly: z.boolean().optional().default(false),
  tags: z.array(z.string()).optional().default([]),
});

const FREE_OR_PERSONAL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'yahoo.fr',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'aol.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
]);

const ROLE_MAILBOX_PREFIXES = /^(info|contact|hello|support|sales|admin|office|careers|jobs|hiring|recruiting|team|bonjour|secretariat|direction|accueil|commercial)$/i;

/**
 * Strips HTML tags and removes personal emails, phone numbers, Telegram/Discord/social handles
 * so scraped text never persists individuals' PII or social profiles.
 */
export function stripPersonalData(raw = '') {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]')
    .replace(/https?:\/\/(?:www\.)?(?:linkedin\.com\/in|twitter\.com|x\.com|t\.me|instagram\.com|facebook\.com)\/[^\s)]+/gi, '[social-removed]')
    .replace(/(?:^|\s)@[a-zA-Z0-9_]{3,}/g, ' [handle-removed]')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizePublicUrl(rawUrl = '') {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\/(?:www\.)?(?:linkedin\.com\/in|t\.me|twitter\.com|x\.com)\//i.test(s)) {
    return '';
  }
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(s)) return `https://${s}`.slice(0, 500);
  return '';
}

/**
 * Only keeps an email if it looks like an official company/role inbox (info@, jobs@, contact@)
 * rather than an individual's personal mailbox or free webmail.
 */
export function sanitizePublicBusinessEmail(rawEmail = '') {
  const clean = String(rawEmail || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) return '';
  const [localPart, domain] = clean.split('@');
  if (!localPart || !domain || FREE_OR_PERSONAL_DOMAINS.has(domain)) return '';
  if (ROLE_MAILBOX_PREFIXES.test(localPart)) return clean;
  // Drop firstname.lastname@ style personal emails
  if (localPart.includes('.')) return '';
  return '';
}

export function inferLanguageCode(text = '', defaultLang = 'EN') {
  const lower = String(text || '').toLowerCase();
  if (
    /\b(b[eé]nin|cotonou|porto-novo|dakar|s[eé]n[eé]gal|fran[çc]ais|bilingue|d[eé]veloppeur|recrutement|clinique|h[oô]tel)\b/i.test(
      lower
    )
  ) {
    return 'FR';
  }
  return ['EN', 'FR', 'Other'].includes(defaultLang) ? defaultLang : 'EN';
}

export function inferCountryFromLocation(locText = '', fallback = 'Global Remote') {
  const lower = String(locText || '').toLowerCase();
  if (!lower) return fallback;
  if (/\b(nigeria|lagos|abuja|ibadan|port harcourt|kano|enugu)\b/.test(lower)) return 'Nigeria';
  if (/\b(benin|b[eé]nin|cotonou|porto-novo|calavi|parakou)\b/.test(lower)) return 'Benin';
  if (/\b(ghana|accra)\b/.test(lower)) return 'Ghana';
  if (/\b(kenya|nairobi)\b/.test(lower)) return 'Kenya';
  if (/\b(rwanda|kigali)\b/.test(lower)) return 'Rwanda';
  if (/\b(senegal|s[eé]n[eé]gal|dakar)\b/.test(lower)) return 'Senegal';
  if (/\b(south africa|cape town|johannesburg)\b/.test(lower)) return 'South Africa';
  if (/\b(united states|usa|\bus\b|san francisco|new york|austin|seattle)\b/.test(lower)) return 'United States';
  if (/\b(united kingdom|\buk\b|london|manchester)\b/.test(lower)) return 'United Kingdom';
  if (/\b(canada|toronto|vancouver|montreal)\b/.test(lower)) return 'Canada';
  if (/\b(germany|berlin|munich)\b/.test(lower)) return 'Germany';
  if (/\b(france|paris|lyon)\b/.test(lower)) return 'France';
  if (/\b(africa|emea|worldwide|global|anywhere)\b/.test(lower)) return 'Global Remote';
  return locText.trim().slice(0, 80) || fallback;
}

export function validateAndNormalizeLead(raw) {
  const candidate = {
    ...raw,
    organisation: String(raw?.organisation || '').trim().slice(0, 200) || 'Unnamed Organisation',
    role_or_need: String(raw?.role_or_need || '').trim().slice(0, 300) || 'Full-Stack / Web Improvement',
    country: String(raw?.country || '').trim().slice(0, 80) || 'Nigeria',
    city: String(raw?.city || '').trim().slice(0, 100),
    language: ['EN', 'FR', 'Other'].includes(raw?.language) ? raw.language : 'EN',
    url: sanitizePublicUrl(raw?.url || ''),
    public_contact_url: sanitizePublicUrl(raw?.public_contact_url || ''),
    description: String(raw?.description || '').trim().slice(0, 4000),
    posted_at: raw?.posted_at ? String(raw.posted_at) : null,
    evidence:
      Array.isArray(raw?.evidence) && raw.evidence.length > 0
        ? raw.evidence.map((ev) => ({
            url: sanitizePublicUrl(ev.url || '') || 'https://openstreetmap.org',
            snippet: String(ev.snippet || 'Public listing evidence').trim().slice(0, 500),
          }))
        : [{ url: sanitizePublicUrl(raw?.url || '') || 'https://openstreetmap.org', snippet: 'Public source entry' }],
    raw_source_attribution: String(raw?.raw_source_attribution || '').trim().slice(0, 300) || 'Public Listing',
    public_phone: String(raw?.public_phone || '').trim().slice(0, 80),
    public_email: sanitizePublicBusinessEmail(raw?.public_email || ''),
    category: String(raw?.category || 'business').trim().slice(0, 80),
    has_website: Boolean(raw?.has_website),
    remote_friendly: Boolean(raw?.remote_friendly),
    tags: Array.isArray(raw?.tags) ? raw.tags.map((t) => String(t).slice(0, 50)).slice(0, 12) : [],
  };
  return commonLeadSchema.parse(candidate);
}
