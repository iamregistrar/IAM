import './clock.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';
import { getActiveSession, loadStudentData } from './storage.js';

const authNavEl = document.getElementById('cat-auth-nav');
const totalCoursesEl = document.getElementById('cat-total-courses');
const totalDeptsEl = document.getElementById('cat-total-depts');
const totalCreditsEl = document.getElementById('cat-total-credits');

const searchInput = document.getElementById('cat-search');
const deptSelect = document.getElementById('cat-dept');
const levelSelect = document.getElementById('cat-level');
const resetBtn = document.getElementById('cat-reset');
const deptPillsEl = document.getElementById('cat-dept-pills');
const resultsCountEl = document.getElementById('cat-results-count');
const statusEl = document.getElementById('catalogue-status');
const sectionsEl = document.getElementById('catalogue-sections');

let allCourses = [];
let activeSession = null;
let studentStatuses = {};

function courseCode(course) {
  return course.course_code || course.code || '';
}

function courseCredits(course) {
  const n = Number(course.credits || course.credit || 0);
  return Number.isFinite(n) ? n : 0;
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

function departmentSlug(dept) {
  return `dept-${String(dept).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function renderCatalogue() {
  const query = searchInput.value.trim().toLowerCase();
  const deptFilter = deptSelect.value;
  const levelFilter = levelSelect.value;

  const filtered = allCourses.filter((course) => {
    const code = courseCode(course);
    const dept = course.department || 'General';

    if (deptFilter && dept !== deptFilter) return false;
    if (!matchesLevel(code, levelFilter)) return false;
    if (query) {
      const hay = `${code} ${course.title || ''} ${dept}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const filteredCredits = filtered.reduce((sum, c) => sum + courseCredits(c), 0);
  resultsCountEl.textContent = `Showing ${filtered.length} of ${allCourses.length} courses (${filteredCredits.toFixed(1)} credits)`;

  if (filtered.length === 0) {
    deptPillsEl.innerHTML = '';
    sectionsEl.innerHTML =
      '<p class="item-box">No courses match the current search or filter criteria.</p>';
    return;
  }

  const byDepartment = new Map();
  for (const course of filtered) {
    const dept = course.department || 'General';
    if (!byDepartment.has(dept)) byDepartment.set(dept, []);
    byDepartment.get(dept).push(course);
  }

  const sortedDepts = Array.from(byDepartment.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  deptPillsEl.innerHTML = sortedDepts
    .map(
      (dept) =>
        `<a class="status-tag cat-jump-link" href="#${escapeHtml(departmentSlug(dept))}">${escapeHtml(dept)} (${byDepartment.get(dept).length})</a>`
    )
    .join('');

  const showStatusCol = Boolean(activeSession);

  sectionsEl.innerHTML = sortedDepts
    .map((dept) => {
      const items = byDepartment
        .get(dept)
        .slice()
        .sort((a, b) => courseCode(a).localeCompare(courseCode(b)));

      const deptCredits = items.reduce((sum, c) => sum + courseCredits(c), 0);

      const rowsHtml = items
        .map((course) => {
          const code = courseCode(course);
          const credits = courseCredits(course);
          const url = `./course.html?code=${encodeURIComponent(code)}`;
          const st = studentStatuses[code] || '';
          const statusLabel =
            st === 'completed' ? 'Completed' : st === 'enrolled' ? 'Enrolled' : '—';

          return `
            <tr>
              <td class="mono"><a href="${url}"><strong>${escapeHtml(code)}</strong></a></td>
              <td><a href="${url}">${escapeHtml(course.title)}</a></td>
              <td class="mono">${escapeHtml(credits.toFixed(1))}</td>
              ${
                showStatusCol
                  ? `<td>${st ? `<span class="status-tag is-enrolled">${statusLabel}</span>` : '<span class="muted">—</span>'}</td>`
                  : ''
              }
              <td><a href="${url}">Open</a></td>
            </tr>
          `;
        })
        .join('');

      return `
        <section class="dept-block" id="${escapeHtml(departmentSlug(dept))}">
          <div class="section-heading-row">
            <h2>${escapeHtml(dept)}</h2>
            <small>${items.length} ${items.length === 1 ? 'course' : 'courses'} &middot; ${deptCredits.toFixed(1)} credits</small>
          </div>
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Course Title</th>
                <th>Credits</th>
                ${showStatusCol ? '<th>Status</th>' : ''}
                <th>Materials</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </section>
      `;
    })
    .join('');
}

[searchInput, deptSelect, levelSelect].forEach((el) => {
  el.addEventListener('input', renderCatalogue);
  el.addEventListener('change', renderCatalogue);
});

resetBtn.addEventListener('click', () => {
  searchInput.value = '';
  deptSelect.value = '';
  levelSelect.value = '';
  renderCatalogue();
});

async function loadCatalogue() {
  try {
    activeSession = await getActiveSession();
    if (activeSession && authNavEl) {
      authNavEl.hidden = false;
    }

    const [csvText, studentData] = await Promise.all([
      fetchContentText('courses.csv'),
      activeSession
        ? loadStudentData(activeSession).catch(() => ({ statuses: {} }))
        : Promise.resolve({ statuses: {} }),
    ]);

    allCourses = parseCsv(csvText);
    studentStatuses = studentData.statuses || {};

    if (allCourses.length === 0) {
      statusEl.textContent = 'No courses found in courses.csv.';
      totalCoursesEl.textContent = '0';
      totalDeptsEl.textContent = '0';
      totalCreditsEl.textContent = '0.0';
      return;
    }

    const depts = Array.from(
      new Set(allCourses.map((c) => c.department || 'General'))
    ).sort((a, b) => a.localeCompare(b));

    const sumCredits = allCourses.reduce((sum, c) => sum + courseCredits(c), 0);
    totalCoursesEl.textContent = String(allCourses.length);
    totalDeptsEl.textContent = String(depts.length);
    totalCreditsEl.textContent = sumCredits.toFixed(1);

    deptSelect.innerHTML =
      '<option value="">All Departments</option>' +
      depts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');

    const paramDept = new URLSearchParams(window.location.search).get('dept');
    if (paramDept && depts.includes(paramDept)) {
      deptSelect.value = paramDept;
    }

    renderCatalogue();
  } catch (error) {
    statusEl.textContent = error.message;
  }
}

loadCatalogue();
