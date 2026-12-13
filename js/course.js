import './clock.js';
import { CONTENT_BASE_URL } from './config.js';
import {
  courseFolderFromCode,
  escapeHtml,
  fetchContentText,
  fetchCourseFiles,
  parseCsv,
} from './csv.js';
import {
  getActiveSession,
  loadStudentData,
  saveItemGrade,
  setCourseStatus,
  startExamTimer,
} from './storage.js';

const studentHeaderEl = document.getElementById('student-header');
const navDashboardEl = document.getElementById('nav-dashboard');
const titleEl = document.getElementById('course-title');
const departmentEl = document.getElementById('course-department');
const creditsEl = document.getElementById('course-credits');
const enrollmentBarEl = document.getElementById('course-enrollment-bar');
const statusEl = document.getElementById('course-status');
const sectionsEl = document.getElementById('course-sections');

let activeSession = null;
let studentData = { enrolled: [], completed: [], statuses: {}, grades: {} };
let currentCourseCode = '';
let currentCourseFolder = '';
let currentRows = [];
let currentRepoFiles = [];
const expandedSections = {
  assignments: true,
  exams: true,
  resources: true,
};

function resolveLinkUrl(courseFolder, rawLink) {
  let clean = String(rawLink || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;

  clean = clean.replace(/^\/+/, '');
  // If Structure.csv listed only a bare filename (no subfolder), match its actual path in the repo.
  if (!clean.includes('/')) {
    const matched = currentRepoFiles.find(
      (f) => f === clean || f.endsWith(`/${clean}`)
    );
    if (matched) {
      clean = matched;
    }
  }

  const encodedParts = clean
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

function renderLinkList(links) {
  if (!links || links.length === 0) return '';
  const anchors = links
    .map((item) => {
      const href = resolveLinkUrl(currentCourseFolder, item);
      if (!href) return '';
      return `<a class="mono" href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(linkLabel(item))}</a>`;
    })
    .filter(Boolean);
  return anchors.length > 0 ? `<p>${anchors.join(' &middot; ')}</p>` : '';
}

function parseExternalLinks(rawLinks) {
  return String(rawLinks || '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

function folderPdfs(folderPrefix) {
  const prefix = `${folderPrefix.toLowerCase()}/`;
  return currentRepoFiles.filter(
    (f) => f.toLowerCase().startsWith(prefix) && /\.pdf$/i.test(f)
  );
}

function matchFilesToItem(item, folderFiles, totalItemsInCategory) {
  const explicit = parseExternalLinks(item.external_links);
  if (explicit.length > 0) {
    return explicit;
  }
  if (folderFiles.length === 0) {
    return [];
  }

  const titleNorm = String(item.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  // If there is only one item in the category (e.g. a single "Assignment" row), attach all PDFs in that folder.
  if (totalItemsInCategory === 1) {
    return folderFiles;
  }

  // Match PDFs whose filename shares a stem with the item title (e.g. Midterms -> midterm.pdf, Final1 -> Final1.pdf).
  const stem = titleNorm.replace(/s$/, '');
  return folderFiles.filter((file) => {
    const base = linkLabel(file).toLowerCase().replace(/\.pdf$/i, '').replace(/[^a-z0-9]/g, '');
    return base.includes(stem) || stem.includes(base);
  });
}

function itemKeyFor(category, item) {
  return `${category}:${item.order || item.title}`;
}

function renderGradedBoxes(items, category, folderPrefix, { showTakeExam = false } = {}) {
  const allFolderPdfs = folderPdfs(folderPrefix);
  const usedFiles = new Set();

  if (items.length === 0 && allFolderPdfs.length === 0) {
    return '<p class="muted">None listed.</p>';
  }

  const boxesHtml = items
    .map((item) => {
      const key = itemKeyFor(category, item);
      const saved = studentData.grades?.[currentCourseCode]?.[key] || null;
      const maxDefault = Number(item.grade) > 0 ? Number(item.grade) : 100;
      const duration = item['duration((hr)'] || item['duration(hr)'] || '';

      const links = matchFilesToItem(item, allFolderPdfs, items.length);
      links.forEach((l) => usedFiles.add(l));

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
            <strong>${escapeHtml(item.title || category)}</strong>
            ${tickHtml}
          </div>
          ${metaParts.length > 0 ? `<p class="muted">${metaParts.join(' &middot; ')}</p>` : ''}
          ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
          ${renderLinkList(links)}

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

  // Any PDFs in Assignment/ or Exams/ not matched to a Structure.csv row still appear below.
  const unmatched = allFolderPdfs.filter((f) => !usedFiles.has(f));
  const extraHtml =
    unmatched.length > 0
      ? `<div class="item-box"><strong>Additional Files (${escapeHtml(folderPrefix)}/)</strong>${renderLinkList(unmatched)}</div>`
      : '';

  return boxesHtml + extraHtml;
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

  const readingsRows = sortByOrder(
    currentRows.filter((r) => /^reading/i.test(r.category || ''))
  );
  const assignments = sortByOrder(
    currentRows.filter((r) => /^assignment/i.test(r.category || ''))
  );
  const exams = sortByOrder(
    currentRows.filter((r) => /^exam/i.test(r.category || ''))
  );
  const resources = sortByOrder(
    currentRows.filter(
      (r) =>
        /^resource/i.test(r.category || '') &&
        (r.title || r.description || parseExternalLinks(r.external_links).length > 0)
    )
  );

  // Reading section combines Structure.csv Reading rows + any PDFs in Readings/
  const readingPdfs = folderPdfs('Readings');
  const linkedInReadings = new Set();
  const readingRowItems = readingsRows.map((r) => {
    const links = parseExternalLinks(r.external_links);
    links.forEach((l) => linkedInReadings.add(l));
    return `
      <li>
        <strong>${escapeHtml(r.title || 'Reading')}</strong>
        ${r.description ? ` — ${escapeHtml(r.description)}` : ''}
        ${renderLinkList(links)}
      </li>
    `;
  });

  const extraReadingPdfs = readingPdfs.filter((f) => !linkedInReadings.has(f));
  const readingFileItems = extraReadingPdfs.map(
    (f) => `<li>${renderLinkList([f])}</li>`
  );

  const readingHtml =
    readingRowItems.length === 0 && readingFileItems.length === 0
      ? '<p class="muted">No readings listed.</p>'
      : `<ul>${readingRowItems.join('')}${readingFileItems.join('')}</ul>`;

  const assignmentsHtml = renderGradedBoxes(assignments, 'Assignment', 'Assignment');
  const examsHtml = renderGradedBoxes(exams, 'Exam', 'Exams', { showTakeExam: true });

  const resourcesHtml =
    resources.length === 0
      ? '<p class="muted">No resources listed.</p>'
      : `<ul>${resources
          .map((r) => {
            const label = r.title || r.description || 'Resource';
            const extraDesc = r.title && r.description ? ` — ${escapeHtml(r.description)}` : '';
            return `
              <li>
                <strong>${escapeHtml(label)}</strong>${extraDesc}
                ${renderLinkList(parseExternalLinks(r.external_links))}
              </li>
            `;
          })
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

function renderEnrollmentBar() {
  if (!enrollmentBarEl || !activeSession || !currentCourseCode) return;
  const st = studentData.statuses?.[currentCourseCode];
  if (!st) {
    enrollmentBarEl.hidden = true;
    return;
  }

  enrollmentBarEl.hidden = false;
  const isCompleted = st === 'completed';
  const badge = `<span class="status-tag ${isCompleted ? 'is-enrolled' : ''}">${isCompleted ? 'Completed' : 'Enrolled'}</span>`;
  const btn =
    activeSession.mode === 'demo'
      ? ''
      : isCompleted
        ? ' <button type="button" id="toggle-course-complete-btn" data-next="enrolled">Reopen Course</button>'
        : ' <button type="button" id="toggle-course-complete-btn" data-next="completed">Mark Completed</button>';

  enrollmentBarEl.innerHTML = badge + btn;
}

enrollmentBarEl?.addEventListener('click', async (event) => {
  const btn = event.target.closest('#toggle-course-complete-btn');
  if (!btn) return;
  const nextStatus = btn.dataset.next;
  btn.disabled = true;
  statusEl.textContent = '';
  try {
    await setCourseStatus(activeSession, currentCourseCode, nextStatus);
    studentData = await loadStudentData(activeSession);
    renderEnrollmentBar();
    statusEl.textContent =
      nextStatus === 'completed'
        ? `Marked ${currentCourseCode} as completed.`
        : `Moved ${currentCourseCode} back to enrolled.`;
  } catch (error) {
    statusEl.textContent = error.message;
    btn.disabled = false;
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

  const [structureResult, repoFiles] = await Promise.all([
    fetchContentText(`${currentCourseFolder}/Structure.csv`).catch((err) => err),
    fetchCourseFiles(currentCourseFolder),
  ]);

  currentRepoFiles = repoFiles;

  if (structureResult instanceof Error) {
    if (currentRepoFiles.length === 0) {
      statusEl.textContent =
        structureResult.status === 404
          ? `Course materials (${currentCourseFolder}/Structure.csv) have not been uploaded yet.`
          : structureResult.message;
      return;
    }
    currentRows = [];
  } else {
    currentRows = parseCsv(structureResult);
  }

  renderEnrollmentBar();
  renderCourseSections();
}

loadCoursePage();
