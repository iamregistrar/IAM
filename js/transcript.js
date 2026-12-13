import './user-badge.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';
import { getActiveSession, loadStudentData, summarizeEnrollments } from './storage.js';

const trName = document.getElementById('tr-name');
const trEmail = document.getElementById('tr-email');
const trProgram = document.getElementById('tr-program');
const trCredits = document.getElementById('tr-credits');
const trGrade = document.getElementById('tr-grade');
const trDate = document.getElementById('tr-date');
const trTbody = document.getElementById('tr-tbody');
const printBtn = document.getElementById('print-pdf-btn');

printBtn.addEventListener('click', () => {
  window.print();
});

async function init() {
  const session = await getActiveSession();
  if (!session) {
    window.location.href = './index.html';
    return;
  }

  trName.textContent = session.name || 'Demo Student';
  trEmail.textContent = session.email || 'demo@iam.edu';
  trProgram.textContent = session.program || 'Bachelors at Analytical Machines';
  trDate.textContent = new Date().toISOString().slice(0, 10);

  let allCourses = [];
  try {
    allCourses = parseCsv(await fetchContentText('courses.csv'));
  } catch {
    // Render with codes even if CSV fails
  }

  const data = await loadStudentData(session);
  const summary = summarizeEnrollments(data, allCourses);

  if (summary.rows.length === 0) {
    trTbody.innerHTML = '<tr><td colspan="4">No enrolled courses.</td></tr>';
  } else {
    trTbody.innerHTML = summary.rows
      .map(({ code, title, credit, gradeInfo, status }) => {
        let gradeText = 'In Progress';
        if (status === 'completed') {
          gradeText = gradeInfo
            ? `${gradeInfo.gpa.toFixed(2)} (${gradeInfo.percentage.toFixed(1)}%)`
            : 'Completed';
        } else if (gradeInfo) {
          gradeText = `${gradeInfo.gpa.toFixed(2)} (${gradeInfo.percentage.toFixed(1)}%) [In Progress]`;
        }

        return `
          <tr>
            <td>${escapeHtml(code)}</td>
            <td>${escapeHtml(title)}</td>
            <td>${escapeHtml(credit.toFixed(1))}</td>
            <td>${escapeHtml(gradeText)}</td>
          </tr>
        `;
      })
      .join('');
  }

  trCredits.textContent = summary.creditsAcquired.toFixed(1);
  trGrade.textContent =
    summary.overallGpa !== null ? summary.overallGpa.toFixed(2) : '—';
}

init();
