import './clock.js';
import { CONTENT_BASE_URL } from './config.js';
import {
  courseFolderFromCode,
  escapeHtml,
  fetchContentText,
  parseCsv,
} from './csv.js';

const titleEl = document.getElementById('course-title');
const metaEl = document.getElementById('course-meta');
const statusEl = document.getElementById('course-status');
const sectionsEl = document.getElementById('course-sections');

function resolveLinkUrl(courseFolder, rawLink) {
  const clean = String(rawLink || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  const encodedParts = clean
    .replace(/^\/+/, '')
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${CONTENT_BASE_URL.replace(/\/+$/, '')}/${encodeURIComponent(courseFolder)}/${encodedParts}`;
}

function linkLabel(rawLink) {
  const clean = String(rawLink || '').trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  const parts = clean.split('/');
  return parts[parts.length - 1] || clean;
}

function renderExternalLinks(courseFolder, rawLinks) {
  const items = String(rawLinks || '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length === 0) return '';

  const anchors = items
    .map((item) => {
      const href = resolveLinkUrl(courseFolder, item);
      if (!href) return '';
      return `<a class="mono" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(linkLabel(item))}</a>`;
    })
    .filter(Boolean);

  return anchors.length > 0 ? `<p>${anchors.join(' &middot; ')}</p>` : '';
}

function renderStructure(courseFolder, rows) {
  const groups = new Map();
  for (const row of rows) {
    const category = row.category || 'Materials';
    if (!groups.has(category)) {
      groups.set(category, []);
    }
    groups.get(category).push(row);
  }

  const html = [];
  for (const [category, items] of groups.entries()) {
    items.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

    const listItems = items
      .map((item) => {
        const duration = item['duration((hr)'] || item['duration(hr)'] || '';
        const metaParts = [];
        if (duration) metaParts.push(`${escapeHtml(duration)} hr`);
        if (item.grade) metaParts.push(`Marks: ${escapeHtml(item.grade)}`);
        if (item.category_weight) metaParts.push(`Weight: ${escapeHtml(item.category_weight)}`);

        return `
          <li>
            <p><strong>${escapeHtml(item.title)}</strong></p>
            ${metaParts.length > 0 ? `<p class="muted">${metaParts.join(' &middot; ')}</p>` : ''}
            ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
            ${renderExternalLinks(courseFolder, item.external_links)}
          </li>
        `;
      })
      .join('');

    html.push(`
      <section>
        <h2>${escapeHtml(category)}</h2>
        <ul class="clean-list">${listItems}</ul>
      </section>
    `);
  }

  sectionsEl.innerHTML = html.join('');
}

async function loadCoursePage() {
  const params = new URLSearchParams(window.location.search);
  const rawCode = params.get('code') || '';
  const courseFolder = courseFolderFromCode(rawCode);

  if (!courseFolder) {
    titleEl.textContent = 'Course not specified';
    statusEl.textContent = 'Select a course from the catalogue.';
    return;
  }

  try {
    const csvText = await fetchContentText('courses.csv');
    const courses = parseCsv(csvText);
    const info = courses.find(
      (c) => courseFolderFromCode(c.course_code || c.code) === courseFolder
    );

    if (info) {
      const displayCode = info.course_code || info.code;
      document.title = `${displayCode}: ${info.title} — IAM`;
      titleEl.textContent = `${displayCode} — ${info.title}`;
      metaEl.textContent = `${info.department} · ${info.credits || info.credit} Credits`;
    } else {
      titleEl.textContent = rawCode || courseFolder;
    }
  } catch {
    titleEl.textContent = rawCode || courseFolder;
  }

  try {
    const structureText = await fetchContentText(`${courseFolder}/Structure.csv`);
    const rows = parseCsv(structureText);
    if (rows.length === 0) {
      statusEl.textContent = 'No materials listed in Structure.csv yet.';
      return;
    }
    renderStructure(courseFolder, rows);
  } catch (error) {
    statusEl.textContent =
      error.status === 404
        ? `Course materials (${courseFolder}/Structure.csv) have not been uploaded yet.`
        : error.message;
  }
}

loadCoursePage();
