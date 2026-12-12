import './clock.js';
import { CONTENT_BASE_URL } from './config.js';
import {
  courseFolderFromCode,
  escapeHtml,
  fetchContentText,
  parseCsv,
} from './csv.js';
import {
  getActiveSession,
  loadStudentData,
  saveItemGrade,
  startExamTimer,
} from './storage.js';

const studentHeaderEl = document.getElementById('student-header');
const navDashboardEl = document.getElementById('nav-dashboard');
const titleEl = document.getElementById('course-title');
const departmentEl = document.getElementById('course-department');
const creditsEl = document.getElementById('course-credits');
const statusEl = document.getElementById('course-status');
const sectionsEl = document.getElementById('course-sections');

let activeSession = null;
let studentData = { enrolled: [], grades: {} };
let currentCourseCode = '';
let currentCourseFolder = '';
let currentRows = [];
const expandedSections = {
  assignments: true,
  exams: true,
  resources: false,
};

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

function itemKeyFor(category, item) {
  return `${category}:${item.order || item.title}`;
}

function renderGradedBoxes(items, category, { showTakeExam = false } = {}) {
  if (items.length === 0) {
    return '<p class="muted">None listed.</p>';
  }

  return items
    .map((item) => {
      const key = itemKeyFor(category, item);
      const saved = studentData.grades?.[currentCourseCode]?.[key] || null;
      const maxDefault = Number(item.grade) > 0 ? Number(item.grade) : 100;
      const duration = item['duration((hr)'] || item['duration(hr)'] || '';

      const metaParts = [];
      if (duration) metaParts.push(`${escapeHtml(duration)} hr`);
      if (item.grade) metaParts.push(`Marks: ${escapeHtml(item.grade)}`);
      if (item.category_weight) metaParts.push(`Weight: ${escapeHtml(item.category_weight)}`);

      const tickHtml = saved
        ? `<span class="tick-mark">&#10003; ${escapeHtml(saved.obtained)}/${escapeHtml(saved.max)}</span>`
        : '';

      const examCode = `${category} ${item.order || ''}`.trim();

      return `
        <div class="item-box" data-item-key="${escapeHtml(key)}">
          <div class="box-header">
            <strong>${escapeHtml(item.title)}</strong>
            ${tickHtml}
          </div>
          ${metaParts.length > 0 ? `<p class="muted">${metaParts.join(' &middot; ')}</p>` : ''}
          ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
          ${renderExternalLinks(currentCourseFolder, item.external_links)}

          <p>
            <button type="button" class="toggle-grade-btn" data-item-key="${escapeHtml(key)}">
              ${saved ? 'Update Grade' : 'Submit Grade'}
            </button>
            ${
              showTakeExam
                ? `<button type="button" class="take-exam-btn" data-exam-code="${escapeHtml(examCode)}" data-duration="${escapeHtml(duration)}">Take Exam</button>`
                : ''
            }
          </p>

          <form class="inline-grade-form" data-item-key="${escapeHtml(key)}" hidden>
            <label>
              Obtained:
              <input type="number" class="grade-obtained" step="0.5" min="0" value="${escapeHtml(saved ? saved.obtained : '')}" style="width:90px;" required>
            </label>
            <label>
              Total:
              <input type="number" class="grade-max" step="0.5" min="1" value="${escapeHtml(saved ? saved.max : maxDefault)}" style="width:90px;" required>
            </label>
            <button type="submit">Save</button>
          </form>
        </div>
      `;
    })
    .join('');
}

function renderExpandableSection(id, title, bodyHtml) {
  const isOpen = Boolean(expandedSections[id]);
  const symbol = isOpen ? '[-]' : '[+]';
  return `
    <section>
      <h2>
        <button type="button" class="toggle-btn section-toggle-btn" data-section="${escapeHtml(id)}">${symbol}</button>
        ${escapeHtml(title)}
      </h2>
      <div ${isOpen ? '' : 'hidden'}>
        ${bodyHtml}
      </div>
    </section>
  `;
}

function renderCourseSections() {
  const sortByOrder = (arr) =>
    arr.slice().sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  const readings = sortByOrder(
    currentRows.filter((r) => /^reading/i.test(r.category || ''))
  );
  const assignments = sortByOrder(
    currentRows.filter((r) => /^assignment/i.test(r.category || ''))
  );
  const exams = sortByOrder(
    currentRows.filter((r) => /^exam/i.test(r.category || ''))
  );
  const resources = sortByOrder(
    currentRows.filter((r) => /^resource/i.test(r.category || ''))
  );

  const readingHtml =
    readings.length === 0
      ? '<p class="muted">No readings listed.</p>'
      : `<ul>${readings
          .map(
            (r) => `
              <li>
                <strong>${escapeHtml(r.title)}</strong>
                ${r.description ? ` — ${escapeHtml(r.description)}` : ''}
                ${renderExternalLinks(currentCourseFolder, r.external_links)}
              </li>
            `
          )
          .join('')}</ul>`;

  const assignmentsHtml = renderGradedBoxes(assignments, 'Assignment');
  const examsHtml = renderGradedBoxes(exams, 'Exam', { showTakeExam: true });

  const resourcesHtml =
    resources.length === 0
      ? '<p class="muted">No resources listed.</p>'
      : `<ul>${resources
          .map(
            (r) => `
              <li>
                <strong>${escapeHtml(r.title)}</strong>
                ${r.description ? ` — ${escapeHtml(r.description)}` : ''}
                ${renderExternalLinks(currentCourseFolder, r.external_links)}
              </li>
            `
          )
          .join('')}</ul>`;

  sectionsEl.innerHTML = `
    <section>
      <h2>Reading</h2>
      ${readingHtml}
    </section>
    ${renderExpandableSection('assignments', 'Assignments', assignmentsHtml)}
    ${renderExpandableSection('exams', 'Exams', examsHtml)}
    ${renderExpandableSection('resources', 'Resources', resourcesHtml)}
  `;
}

sectionsEl.addEventListener('click', (event) => {
  const secBtn = event.target.closest('.section-toggle-btn');
  if (secBtn) {
    const sec = secBtn.dataset.section;
    expandedSections[sec] = !expandedSections[sec];
    renderCourseSections();
    return;
  }

  const gradeToggleBtn = event.target.closest('.toggle-grade-btn');
  if (gradeToggleBtn) {
    const box = gradeToggleBtn.closest('.item-box');
    const form = box?.querySelector('.inline-grade-form');
    if (form) {
      form.hidden = !form.hidden;
    }
    return;
  }

  const takeExamBtn = event.target.closest('.take-exam-btn');
  if (takeExamBtn) {
    startExamTimer({
      courseCode: currentCourseCode,
      examCode: takeExamBtn.dataset.examCode || 'Exam',
      durationHours: takeExamBtn.dataset.duration || '',
    });
    statusEl.textContent = `Exam timer started for ${currentCourseCode} (${takeExamBtn.dataset.examCode}).`;
  }
});

sectionsEl.addEventListener('submit', async (event) => {
  const form = event.target.closest('.inline-grade-form');
  if (!form) return;
  event.preventDefault();

  const key = form.dataset.itemKey;
  const obtained = Number(form.querySelector('.grade-obtained').value);
  const max = Number(form.querySelector('.grade-max').value);

  if (!(max > 0) || obtained < 0) {
    statusEl.textContent = 'Enter valid obtained and total marks.';
    return;
  }

  try {
    await saveItemGrade(activeSession, currentCourseCode, key, { obtained, max });
    studentData = await loadStudentData(activeSession);
    statusEl.textContent = `Saved grade (${obtained}/${max}) for ${currentCourseCode}.`;
    renderCourseSections();
  } catch (error) {
    statusEl.textContent = error.message;
  }
});

async function loadCoursePage() {
  activeSession = await getActiveSession();
  if (activeSession) {
    const modeLabel = activeSession.mode === 'demo' ? ' [Demo Read-Only]' : '';
    studentHeaderEl.textContent = `${activeSession.name} (${activeSession.email})${modeLabel}`;
    navDashboardEl.hidden = false;
    try {
      studentData = await loadStudentData(activeSession);
    } catch {
      // Keep empty grades if lookup fails
    }
  }

  const params = new URLSearchParams(window.location.search);
  const rawCode = params.get('code') || '';
  currentCourseFolder = courseFolderFromCode(rawCode);

  if (!currentCourseFolder) {
    titleEl.textContent = 'Course not specified';
    statusEl.textContent = 'Select a course from the catalogue.';
    return;
  }

  try {
    const csvText = await fetchContentText('courses.csv');
    const courses = parseCsv(csvText);
    const info = courses.find(
      (c) => courseFolderFromCode(c.course_code || c.code) === currentCourseFolder
    );

    if (info) {
      currentCourseCode = info.course_code || info.code;
      document.title = `${currentCourseCode}: ${info.title} — IAM`;
      titleEl.textContent = `${currentCourseCode}: ${info.title}`;
      departmentEl.textContent = info.department || '';
      creditsEl.textContent = `Credits: ${info.credits || info.credit || '—'} Credits`;
    } else {
      currentCourseCode = rawCode || currentCourseFolder;
      titleEl.textContent = currentCourseCode;
    }
  } catch {
    currentCourseCode = rawCode || currentCourseFolder;
    titleEl.textContent = currentCourseCode;
  }

  try {
    const structureText = await fetchContentText(`${currentCourseFolder}/Structure.csv`);
    currentRows = parseCsv(structureText);
    if (currentRows.length === 0) {
      statusEl.textContent = 'No materials listed in Structure.csv yet.';
      return;
    }
    renderCourseSections();
  } catch (error) {
    statusEl.textContent =
      error.status === 404
        ? `Course materials (${currentCourseFolder}/Structure.csv) have not been uploaded yet.`
        : error.message;
  }
}

loadCoursePage();
