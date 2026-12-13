import './clock.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';
import {
  dropCourse,
  enrollInCourse,
  getActiveSession,
  loadStudentData,
  setCourseStatus,
} from './storage.js';

const studentInfoEl = document.getElementById('mc-student-info');
const demoBannerEl = document.getElementById('mc-demo-banner');
const enrolledCountEl = document.getElementById('mc-enrolled-count');
const enrolledCreditsEl = document.getElementById('mc-enrolled-credits');
const completedCountEl = document.getElementById('mc-completed-count');
const statusMsgEl = document.getElementById('mc-status-msg');
const scheduleNoteEl = document.getElementById('mc-schedule-note');
const currentTbodyEl = document.getElementById('mc-current-tbody');

const searchInput = document.getElementById('mc-search');
const deptSelect = document.getElementById('mc-dept');
const levelSelect = document.getElementById('mc-level');
const statusSelect = document.getElementById('mc-status');
const resetBtn = document.getElementById('mc-reset');
const resultsCountEl = document.getElementById('mc-results-count');
const catalogueSectionsEl = document.getElementById('mc-catalogue-sections');

let activeSession = null;
let allCourses = [];
let studentData = { enrolled: [], completed: [], statuses: {}, grades: {} };

function courseCode(course) {
  return course.course_code || course.code || '';
}

function courseCredits(course) {
  const num = Number(course.credits || course.credit || 0);
  return Number.isFinite(num) ? num : 0;
}

function courseNumber(code) {
  const match = String(code).match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function matchesLevel(code, levelFilter) {
  if (!levelFilter) return true;
  const num = courseNumber(code);
  if (levelFilter === '100') return num >= 100 && num < 200;
  if (levelFilter === '200') return num >= 200 && num < 300;
  if (levelFilter === '300') return num >= 300;
  return true;
}

function statusOf(code) {
  return studentData.statuses?.[code] || '';
}

function renderSummaryAndSchedule() {
  const enrolledCodes = studentData.enrolled || [];
  const completedCodes = studentData.completed || [];

  const mapRow = (code, status) => {
    const info = allCourses.find((c) => courseCode(c) === code);
    return {
      code,
      title: info ? info.title : code,
      dept: info ? info.department || 'General' : 'General',
      credits: info ? courseCredits(info) : 0,
      status,
    };
  };

  const enrolledRows = enrolledCodes.map((c) => mapRow(c, 'enrolled'));
  const completedRows = completedCodes.map((c) => mapRow(c, 'completed'));
  const allMine = [...enrolledRows, ...completedRows];

  const activeCredits = enrolledRows.reduce((sum, r) => sum + r.credits, 0);

  enrolledCountEl.textContent = String(enrolledRows.length);
  enrolledCreditsEl.textContent = activeCredits.toFixed(1);
  completedCountEl.textContent = String(completedRows.length);
  scheduleNoteEl.textContent = `${enrolledRows.length} enrolled · ${completedRows.length} completed`;

  if (allMine.length === 0) {
    currentTbodyEl.innerHTML =
      '<tr><td colspan="6">No courses yet. Select <strong>Enroll</strong> from the directory below.</td></tr>';
    return;
  }

  currentTbodyEl.innerHTML = allMine
    .map((row) => {
      const isCompleted = row.status === 'completed';
      return `
        <tr>
          <td class="mono"><a href="./course.html?code=${encodeURIComponent(row.code)}"><strong>${escapeHtml(row.code)}</strong></a></td>
          <td>${escapeHtml(row.title)}</td>
          <td>${escapeHtml(row.dept)}</td>
          <td class="mono">${escapeHtml(row.credits.toFixed(1))}</td>
          <td>
            <span class="status-tag ${isCompleted ? 'is-enrolled' : ''}">
              ${isCompleted ? 'Completed' : 'Enrolled'}
            </span>
          </td>
          <td class="mono">
            ${
              isCompleted
                ? `<button type="button" class="reopen-btn" data-code="${escapeHtml(row.code)}">Reopen</button>`
                : `<button type="button" class="complete-btn" data-code="${escapeHtml(row.code)}">Complete</button>`
            }
            <button type="button" class="drop-btn" data-code="${escapeHtml(row.code)}">Drop</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderDirectory() {
  const query = searchInput.value.trim().toLowerCase();
  const deptFilter = deptSelect.value;
  const levelFilter = levelSelect.value;
  const statusFilter = statusSelect.value;

  const filtered = allCourses.filter((course) => {
    const code = courseCode(course);
    const dept = course.department || 'General';
    const st = statusOf(code);

    if (deptFilter && dept !== deptFilter) return false;
    if (!matchesLevel(code, levelFilter)) return false;
    if (statusFilter === 'available' && st) return false;
    if (statusFilter === 'enrolled' && st !== 'enrolled') return false;
    if (statusFilter === 'completed' && st !== 'completed') return false;

    if (query) {
      const hay = `${code} ${course.title || ''} ${dept}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  resultsCountEl.textContent = `Showing ${filtered.length} of ${allCourses.length} courses`;

  if (allCourses.length === 0) {
    catalogueSectionsEl.innerHTML = '<p>No courses found in courses.csv.</p>';
    return;
  }

  if (filtered.length === 0) {
    catalogueSectionsEl.innerHTML =
      '<p class="item-box">No courses match the selected filters.</p>';
    return;
  }

  const byDept = new Map();
  for (const course of filtered) {
    const dept = course.department || 'General';
    if (!byDept.has(dept)) byDept.set(dept, []);
    byDept.get(dept).push(course);
  }

  const sortedDepts = Array.from(byDept.keys()).sort((a, b) => a.localeCompare(b));

  catalogueSectionsEl.innerHTML = sortedDepts
    .map((dept) => {
      const items = byDept
        .get(dept)
        .slice()
        .sort((a, b) => courseCode(a).localeCompare(courseCode(b)));

      const rowsHtml = items
        .map((course) => {
          const code = courseCode(course);
          const credits = courseCredits(course);
          const st = statusOf(code);

          const statusLabel =
            st === 'completed' ? 'Completed' : st === 'enrolled' ? 'Enrolled' : 'Available';

          let actionsHtml = `<button type="button" class="enroll-btn" data-code="${escapeHtml(code)}">Enroll</button>`;
          if (st === 'enrolled') {
            actionsHtml = `
              <button type="button" class="complete-btn" data-code="${escapeHtml(code)}">Complete</button>
              <button type="button" class="drop-btn" data-code="${escapeHtml(code)}">Drop</button>
            `;
          } else if (st === 'completed') {
            actionsHtml = `
              <button type="button" class="reopen-btn" data-code="${escapeHtml(code)}">Reopen</button>
              <button type="button" class="drop-btn" data-code="${escapeHtml(code)}">Drop</button>
            `;
          }

          return `
            <tr>
              <td class="mono"><a href="./course.html?code=${encodeURIComponent(code)}"><strong>${escapeHtml(code)}</strong></a></td>
              <td>${escapeHtml(course.title)}</td>
              <td class="mono">${escapeHtml(credits.toFixed(1))}</td>
              <td>
                <span class="status-tag ${st ? 'is-enrolled' : ''}">
                  ${statusLabel}
                </span>
              </td>
              <td class="mono">${actionsHtml}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <section class="dept-block">
          <div class="section-heading-row">
            <h3>${escapeHtml(dept)}</h3>
            <small>${items.length} ${items.length === 1 ? 'course' : 'courses'}</small>
          </div>
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Course Title</th>
                <th>Credits</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </section>
      `;
    })
    .join('');
}

function renderAll() {
  renderSummaryAndSchedule();
  renderDirectory();
}

async function handleAction(event) {
  const enrollBtn = event.target.closest('.enroll-btn');
  const completeBtn = event.target.closest('.complete-btn');
  const reopenBtn = event.target.closest('.reopen-btn');
  const dropBtn = event.target.closest('.drop-btn');
  const btn = enrollBtn || completeBtn || reopenBtn || dropBtn;
  if (!btn) return;

  const code = btn.dataset.code;
  const info = allCourses.find((c) => courseCode(c) === code);
  const label = info ? `${code} — ${info.title}` : code;

  statusMsgEl.textContent = '';
  btn.disabled = true;

  try {
    if (enrollBtn) {
      await enrollInCourse(activeSession, code);
      statusMsgEl.textContent = `Enrolled in ${label}.`;
    } else if (completeBtn) {
      await setCourseStatus(activeSession, code, 'completed');
      statusMsgEl.textContent = `Marked ${label} as completed.`;
    } else if (reopenBtn) {
      await setCourseStatus(activeSession, code, 'enrolled');
      statusMsgEl.textContent = `Moved ${label} back to enrolled courses.`;
    } else {
      await dropCourse(activeSession, code);
      statusMsgEl.textContent = `Dropped ${label}.`;
    }
    studentData = await loadStudentData(activeSession);
    renderAll();
  } catch (error) {
    statusMsgEl.textContent = error.message;
    btn.disabled = false;
  }
}

currentTbodyEl.addEventListener('click', handleAction);
catalogueSectionsEl.addEventListener('click', handleAction);

[searchInput, deptSelect, levelSelect, statusSelect].forEach((el) => {
  el.addEventListener('input', renderDirectory);
  el.addEventListener('change', renderDirectory);
});

resetBtn.addEventListener('click', () => {
  searchInput.value = '';
  deptSelect.value = '';
  levelSelect.value = '';
  statusSelect.value = '';
  renderDirectory();
});

async function init() {
  activeSession = await getActiveSession();
  if (!activeSession) {
    window.location.href = './index.html';
    return;
  }

  studentInfoEl.textContent = `${activeSession.name} (${activeSession.studentId}) · ${activeSession.program}`;
  if (activeSession.mode === 'demo') {
    demoBannerEl.hidden = false;
  }

  try {
    const [csvText, loadedData] = await Promise.all([
      fetchContentText('courses.csv'),
      loadStudentData(activeSession),
    ]);
    allCourses = parseCsv(csvText);
    studentData = loadedData;

    const depts = Array.from(
      new Set(allCourses.map((c) => c.department || 'General'))
    ).sort((a, b) => a.localeCompare(b));

    deptSelect.innerHTML =
      '<option value="">All Departments</option>' +
      depts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  } catch (error) {
    statusMsgEl.textContent = error.message || 'Could not load course registry.';
  }

  renderAll();
}

init();
