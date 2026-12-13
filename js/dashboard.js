import './clock.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';
import {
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

const toggleCompletedBtn = document.getElementById('toggle-completed-btn');
const completedCountEl = document.getElementById('completed-count');
const completedPanel = document.getElementById('completed-panel');
const completedTbody = document.getElementById('completed-tbody');

let activeSession = null;
let allCourses = [];
let studentData = { enrolled: [], completed: [], grades: {} };

function renderCourseRows(rows, emptyMessage) {
  if (rows.length === 0) {
    return `<tr><td colspan="4">${emptyMessage}</td></tr>`;
  }
  return rows
    .map(({ code, title, credit, gradeInfo }) => {
      const gradeText = gradeInfo
        ? `${gradeInfo.gpa.toFixed(2)} (${gradeInfo.percentage.toFixed(1)}%)`
        : '—';

      return `
        <tr>
          <td class="mono"><a href="./course.html?code=${encodeURIComponent(code)}">${escapeHtml(code)}</a></td>
          <td>${escapeHtml(title)}</td>
          <td class="mono">${escapeHtml(credit.toFixed(1))}</td>
          <td class="mono">${escapeHtml(gradeText)}</td>
        </tr>
      `;
    })
    .join('');
}

function renderDashboard() {
  const summary = summarizeEnrollments(studentData, allCourses);

  enrolledTbody.innerHTML = renderCourseRows(
    summary.enrolledRows,
    'No active enrolled courses. Use Enroll and Drop Courses below.'
  );

  completedCountEl.textContent = String(summary.completedRows.length);
  completedTbody.innerHTML = renderCourseRows(
    summary.completedRows,
    'No completed courses yet.'
  );

  const overallGrade =
    summary.overallGpa !== null ? summary.overallGpa.toFixed(2) : '—';
  standingEl.textContent = `Credit Acquired: ${summary.creditsAcquired.toFixed(1)}   Grade: ${overallGrade}`;
}

toggleCompletedBtn.addEventListener('click', () => {
  const isHidden = completedPanel.hidden;
  completedPanel.hidden = !isHidden;
  toggleCompletedBtn.textContent = isHidden ? '[-]' : '[+]';
  toggleCompletedBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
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
