import './clock.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';
import {
  dropCourse,
  enrollInCourse,
  getActiveSession,
  loadStudentData,
  signOutAll,
  summarizeEnrollments,
} from './storage.js';

const nameEl = document.getElementById('student-name');
const emailEl = document.getElementById('student-email');
const programEl = document.getElementById('student-program');
const standingEl = document.getElementById('student-standing');
const signoutBtn = document.getElementById('signout-btn');
const statusEl = document.getElementById('dashboard-status');

const enrolledTbody = document.getElementById('enrolled-tbody');
const toggleEnrollBtn = document.getElementById('toggle-enroll-btn');
const enrollPanel = document.getElementById('enroll-panel');
const manageCoursesList = document.getElementById('manage-courses-list');

let activeSession = null;
let allCourses = [];
let studentData = { enrolled: [], grades: {} };

function renderDashboard() {
  const enrolledSet = new Set(studentData.enrolled);
  const summary = summarizeEnrollments(studentData, allCourses);

  if (summary.rows.length === 0) {
    enrolledTbody.innerHTML =
      '<tr><td colspan="4">No enrolled courses yet. Use Enroll and Drop Courses below.</td></tr>';
  } else {
    enrolledTbody.innerHTML = summary.rows
      .map(({ code, title, credit, gradeInfo }) => {
        const gradeText = gradeInfo
          ? `${gradeInfo.gpa.toFixed(2)} (${gradeInfo.percentage.toFixed(1)}%)`
          : '—';

        return `
          <tr>
            <td><a href="./course.html?code=${encodeURIComponent(code)}">${escapeHtml(code)}</a></td>
            <td>${escapeHtml(title)}</td>
            <td>${escapeHtml(credit.toFixed(1))}</td>
            <td>${escapeHtml(gradeText)}</td>
          </tr>
        `;
      })
      .join('');
  }

  const overallGrade =
    summary.overallGpa !== null ? summary.overallGpa.toFixed(2) : '—';
  standingEl.textContent = `Credit Acquired: ${summary.creditsAcquired.toFixed(1)}   Grade: ${overallGrade}`;

  if (allCourses.length === 0) {
    manageCoursesList.innerHTML = '<li>No courses found in courses.csv.</li>';
  } else {
    manageCoursesList.innerHTML = allCourses
      .map((c) => {
        const code = c.course_code || c.code || '';
        const credits = c.credits || c.credit || '';
        const isEnrolled = enrolledSet.has(code);
        return `
          <li>
            <strong>${escapeHtml(code)}</strong> — ${escapeHtml(c.title)}
            (${escapeHtml(c.department)} &middot; ${escapeHtml(credits)} Credits)
            ${
              isEnrolled
                ? `<button type="button" class="drop-btn" data-code="${escapeHtml(code)}">Drop</button>`
                : `<button type="button" class="enroll-btn" data-code="${escapeHtml(code)}">Enroll</button>`
            }
          </li>
        `;
      })
      .join('');
  }
}

toggleEnrollBtn.addEventListener('click', () => {
  const isHidden = enrollPanel.hidden;
  enrollPanel.hidden = !isHidden;
  toggleEnrollBtn.textContent = isHidden
    ? '[-] Enroll and Drop Courses'
    : '[+] Enroll and Drop Courses';
});

manageCoursesList.addEventListener('click', async (event) => {
  const enrollBtn = event.target.closest('.enroll-btn');
  const dropBtn = event.target.closest('.drop-btn');
  if (!enrollBtn && !dropBtn) return;

  statusEl.textContent = '';
  try {
    if (enrollBtn) {
      await enrollInCourse(activeSession, enrollBtn.dataset.code);
    } else if (dropBtn) {
      await dropCourse(activeSession, dropBtn.dataset.code);
    }
    studentData = await loadStudentData(activeSession);
    renderDashboard();
  } catch (error) {
    statusEl.textContent = error.message;
  }
});

signoutBtn.addEventListener('click', async () => {
  await signOutAll();
  window.location.href = './index.html';
});

async function init() {
  activeSession = await getActiveSession();
  if (!activeSession) {
    window.location.href = './index.html';
    return;
  }

  nameEl.textContent =
    activeSession.mode === 'demo'
      ? `${activeSession.name} (Demo Mode — Read Only)`
      : `${activeSession.name} (${activeSession.studentId})`;
  emailEl.textContent = activeSession.email;
  programEl.textContent = activeSession.program;

  try {
    const [csvText, loadedData] = await Promise.all([
      fetchContentText('courses.csv'),
      loadStudentData(activeSession),
    ]);
    allCourses = parseCsv(csvText);
    studentData = loadedData;
  } catch (error) {
    statusEl.textContent = error.message;
  }

  renderDashboard();
}

init();
