import {
  validateAndNormalizeLead,
  stripPersonalData,
  inferLanguageCode,
} from './leadSchema.js';

/**
 * Lightweight RFC-4180 CSV parser (zero extra npm dependencies).
 */
export function parseCsvMatrix(rawCsv = '') {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const text = String(rawCsv || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export function parseLeadsCsv(rawCsv = '') {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length < 2) return [];

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/[\s-]+/g, '_'));
  const colIdx = (...aliases) => headers.findIndex((h) => aliases.includes(h));

  const idxOrg = colIdx('organisation', 'organization', 'company', 'businessname', 'business_name', 'name');
  const idxRole = colIdx('role_or_need', 'role', 'need', 'category', 'service');
  const idxCountry = colIdx('country', 'region');
  const idxCity = colIdx('city', 'location');
  const idxLang = colIdx('language', 'lang');
  const idxUrl = colIdx('url', 'website', 'websiteurl', 'website_url', 'site');
  const idxContact = colIdx('public_contact_url', 'contact_url', 'contact_page');
  const idxEmail = colIdx('public_email', 'email', 'business_email');
  const idxPhone = colIdx('public_phone', 'phone');
  const idxDesc = colIdx('description', 'notes', 'summary');

  const parsed = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    const org = idxOrg >= 0 ? cells[idxOrg] : cells[0];
    if (!org) continue;

    const rawUrl = idxUrl >= 0 ? cells[idxUrl] || '' : '';
    const contactUrl = idxContact >= 0 ? cells[idxContact] || '' : rawUrl;
    const country = idxCountry >= 0 ? cells[idxCountry] || 'Nigeria' : 'Nigeria';
    const city = idxCity >= 0 ? cells[idxCity] || '' : '';
    const rawDesc = idxDesc >= 0 ? cells[idxDesc] || '' : '';
    const cleanDesc = stripPersonalData(rawDesc);
    const rawLang = (idxLang >= 0 ? cells[idxLang] : '').toUpperCase();
    const lang = ['EN', 'FR', 'Other'].includes(rawLang)
      ? rawLang
      : inferLanguageCode(`${country} ${city} ${cleanDesc}`, 'EN');

    parsed.push(
      validateAndNormalizeLead({
        id: `csv:${r}:${org.toLowerCase().slice(0, 32)}`,
        source: 'csv_import',
        organisation: org,
        role_or_need:
          (idxRole >= 0 ? cells[idxRole] : '') ||
          (rawUrl ? 'Website Audit & Improvement' : 'No web presence — starter website setup'),
        country,
        city,
        language: lang,
        url: rawUrl,
        public_contact_url: contactUrl || rawUrl || 'https://openstreetmap.org',
        description: cleanDesc || `Imported CSV business lead (${country})`,
        posted_at: null,
        evidence: [
          {
            url: contactUrl || rawUrl || 'https://openstreetmap.org',
            snippet: `CSV row #${r}: ${org}${city ? ` (${city}, ${country})` : ''}`,
          },
        ],
        raw_source_attribution: 'Imported by user via CSV (public business records only)',
        public_email: idxEmail >= 0 ? cells[idxEmail] || '' : '',
        public_phone: idxPhone >= 0 ? cells[idxPhone] || '' : '',
        has_website: Boolean(rawUrl),
        remote_friendly: true,
      })
    );
  }
  return parsed;
}

function escapeCsvCell(val = '') {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function leadsToCsv(leads = []) {
  const headers = [
    'Organisation',
    'Role_or_Need',
    'Source',
    'Attribution',
    'Country',
    'City',
    'Language',
    'URL',
    'Lead_Score',
    'Trust_Score',
    'Status',
    'FollowUp_Date',
    'Offers_Summary',
    'Notes',
  ];
  const lines = [headers.join(',')];
  for (const l of leads) {
    const offersSummary = (l.offers || [])
      .map((o) => `${o.title} (${o.effort}, ${o.priceLabel})`)
      .join(' | ');
    lines.push(
      [
        l.businessName || l.organisation || '',
        l.roleOrNeed || l.role_or_need || l.category || '',
        l.source || '',
        l.rawSourceAttribution || l.raw_source_attribution || '',
        l.country || '',
        l.city || '',
        l.language || 'EN',
        l.websiteUrl || l.url || '',
        l.scores?.effectiveScore ?? '',
        l.verification?.trustScore ?? '',
        l.status || 'new',
        l.followUpDate ? new Date(l.followUpDate).toISOString().slice(0, 10) : '',
        offersSummary,
        l.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export function leadsToMarkdown(leads = []) {
  const lines = [
    `# Room Zero — Lead Pipeline Export (${leads.length} leads)`,
    '',
    '| Organisation | Source | Country | Lang | Score | Status | URL | Offers |',
    '|---|---|---|---|---:|---|---|---|',
  ];
  for (const l of leads) {
    const score = l.scores?.effectiveScore != null ? `${l.scores.effectiveScore}/100` : '—';
    const url = l.websiteUrl || l.url || 'No web presence';
    const offers = (l.offers || []).map((o) => `${o.title} (${o.priceLabel})`).join('; ') || '—';
    const safeCell = (x) => String(x || '').replace(/\|/g, '/').replace(/\r?\n/g, ' ');
    lines.push(
      `| ${safeCell(l.businessName || l.organisation)} | ${safeCell(l.source)} | ${safeCell(
        l.country
      )} | ${safeCell(l.language || 'EN')} | ${score} | ${safeCell(l.status || 'new')} | ${safeCell(
        url
      )} | ${safeCell(offers)} |`
    );
  }
  return lines.join('\n');
}
