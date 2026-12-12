import { CONTENT_BASE_URL, CONTENT_FALLBACK_URL } from './config.js';

/**
 * Escapes special HTML characters so dynamic text cannot inject HTML/scripts.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Parses CSV text (RFC-4180 style) into an array of objects keyed by header name.
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const input = String(text || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((v) => v.trim() !== ''));
  if (nonEmpty.length === 0) {
    return [];
  }

  const headers = nonEmpty[0].map((h) => h.trim().toLowerCase());
  return nonEmpty.slice(1).map((cols) => {
    const record = {};
    headers.forEach((header, idx) => {
      record[header] = (cols[idx] || '').trim();
    });
    return record;
  });
}

/**
 * Converts a course code like "MATH 102" into its folder name "MATH102".
 */
export function courseFolderFromCode(code) {
  return String(code || '')
    .replace(/\s+/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Fetches a text file (CSV) from CONTENT_BASE_URL, falling back to
 * CONTENT_FALLBACK_URL if CORS blocks the primary fetch.
 */
export async function fetchContentText(relativePath) {
  const cleanPath = String(relativePath || '').replace(/^\/+/, '');
  const urls = [
    `${CONTENT_BASE_URL.replace(/\/+$/, '')}/${cleanPath}`,
    `${CONTENT_FALLBACK_URL.replace(/\/+$/, '')}/${cleanPath}`,
  ];

  let lastStatus = 0;
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) {
        return await response.text();
      }
      lastStatus = response.status;
    } catch {
      // Try next URL (for example if CORS blocked the primary domain)
    }
  }

  const err = new Error(`Could not load ${cleanPath}${lastStatus ? ` (${lastStatus})` : ''}`);
  err.status = lastStatus;
  throw err;
}

