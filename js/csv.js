import {
  CONTENT_BASE_URL,
  CONTENT_FALLBACK_URL,
  GITHUB_CONTENT_BRANCH,
  GITHUB_CONTENT_REPO,
} from './config.js';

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

const TREE_CACHE_KEY = 'iam_courses_tree_cache';

/**
 * Fetches the list of files inside a course folder from GitHub (cached in sessionStorage).
 * Returns paths relative to the course folder, e.g. "Readings/Notes.pdf".
 */
export async function fetchCourseFiles(courseFolder) {
  let allPaths = null;

  try {
    const cached = JSON.parse(sessionStorage.getItem(TREE_CACHE_KEY) || 'null');
    if (cached && Array.isArray(cached.paths) && Date.now() - cached.ts < 5 * 60 * 1000) {
      allPaths = cached.paths;
    }
  } catch {
    // Ignore invalid cache
  }

  if (!allPaths) {
    try {
      const url = `https://api.github.com/repos/${GITHUB_CONTENT_REPO}/git/trees/${encodeURIComponent(GITHUB_CONTENT_BRANCH)}?recursive=1`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        allPaths = (data.tree || [])
          .filter((item) => item.type === 'blob' && !item.path.endsWith('.keep'))
          .map((item) => item.path);
        sessionStorage.setItem(
          TREE_CACHE_KEY,
          JSON.stringify({ ts: Date.now(), paths: allPaths })
        );
      }
    } catch {
      return [];
    }
  }

  if (!allPaths) {
    return [];
  }

  const prefix = `${courseFolder}/`;
  return allPaths
    .filter((p) => p.startsWith(prefix))
    .map((p) => p.slice(prefix.length));
}

