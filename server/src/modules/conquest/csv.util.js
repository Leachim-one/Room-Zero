/**
 * Minimal, dependency-free RFC-4180 CSV parser and serializer for Meta AI Ads leads.
 * Neutralizes spreadsheet formula prefixes on export to prevent CSV injection.
 */

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeLeadsToCsv(leads = []) {
  const headers = [
    'business',
    'niche',
    'channel',
    'observation',
    'status',
    'date_messaged',
    'day3_followup',
    'day7_followup',
    'notes',
  ];

  const lines = [headers.join(',')];
  for (const lead of leads) {
    const f3 = (lead.followups || []).find((f) => f.dayOffset === 3)?.dueDate || '';
    const f7 = (lead.followups || []).find((f) => f.dayOffset === 7)?.dueDate || '';
    const row = [
      lead.business || '',
      lead.niche || '',
      lead.channel || 'Instagram',
      lead.observation || '',
      lead.status || 'found',
      lead.date_messaged || '',
      f3,
      f7,
      lead.notes || '',
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

export function parseCsvRecords(rawText = '') {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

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
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((cell) => String(cell || '').trim() !== ''));
  if (nonEmpty.length < 2) return [];

  const headerMap = nonEmpty[0].map((h) =>
    String(h || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
  );

  const records = [];
  for (let i = 1; i < nonEmpty.length; i += 1) {
    const cells = nonEmpty[i];
    const obj = {};
    for (let c = 0; c < headerMap.length; c += 1) {
      const key = headerMap[c];
      if (!key) continue;
      let val = String(cells[c] ?? '').trim();
      if (val.startsWith("'") && FORMULA_PREFIX.test(val.slice(1))) {
        val = val.slice(1);
      }
      obj[key] = val;
    }
    records.push(obj);
  }

  return records;
}
