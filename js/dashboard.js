import './clock.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';

const STORAGE_KEY = 'iam_demo_data';
const SESSION_KEY = 'iam_demo_session';

const studentInfoEl = document.getElementById('student-info');
const signoutBtn = document.getElementById('signout-btn');
const statusEl = document.getElementById('dashboard-status');
const enrolledListEl = document.getElementById('enrolled-list');
const availableListEl = document.getElementById('available-list');

const marksForm = document.getElementById('marks-form');
const marksCourseSelect = document.getElementById('marks-course');
const marksExamInput = document.getElementById('marks-exam');
const marksObtainedInput = document.getElementById('marks-obtained');
const marksMaxInput = document.getElementById('marks-max');
const marksNotesInput = document.getElementById('marks-notes');
const marksListEl = document.getElementById('marks-list');

let allCourses = [];

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}

function loadDemoData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && Array.isArray(saved.enrolled) && Array.isArray(saved.marks)) {
      return saved;
    }
  } catch {
    // Ignore corrupted local storage
  }
  return {
    enrolled: ['CS 201'],
    marks: [],
  };
}

function saveDemoData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function findCourse(code) {
  return allCourses.find((c) => (c.course_code || c.code) === code);
}

function renderDashboard() {
  const data = loadDemoData();
  const enrolledSet = new Set(data.enrolled);

  // 1. Enrolled courses
  if (data.enrolled.length === 0) {
    enrolledListEl.innerHTML = '<li>No courses enrolled yet.</li>';
  } else {
    enrolledListEl.innerHTML = data.enrolled
      .map((code) => {
        const info = findCourse(code);
        const title = info ? info.title : '';
        const credits = info ? `${info.credits || info.credit} Credits` : '';
        return `
          <li>
            <a href="./course.html?code=${encodeURIComponent(code)}">
              <strong>${escapeHtml(code)}</strong>${title ? ` — ${escapeHtml(title)}` : ''}
            </a>
            ${credits ? ` (${escapeHtml(credits)})` : ''}
            <button type="button" class="drop-btn" data-code="${escapeHtml(code)}">Drop</button>
          </li>
        `;
      })
      .join('');
  }

  // 2. Course dropdown in Self-Evaluated Marks form
  if (data.enrolled.length === 0) {
    marksCourseSelect.innerHTML = '<option value="">Enroll in a course first</option>';
  } else {
    marksCourseSelect.innerHTML = data.enrolled
      .map((code) => `<option value="${escapeHtml(code)}">${escapeHtml(code)}</option>`)
      .join('');
  }

  // 3. Recorded marks
  if (data.marks.length === 0) {
    marksListEl.innerHTML = '<li>No self-evaluated marks recorded yet.</li>';
  } else {
    marksListEl.innerHTML = data.marks
      .map(
        (m, idx) => `
          <li>
            <strong>${escapeHtml(m.course)}</strong> &middot; ${escapeHtml(m.exam)}:
            ${escapeHtml(m.obtained)} / ${escapeHtml(m.max)}
            ${m.notes ? ` — ${escapeHtml(m.notes)}` : ''}
            <button type="button" class="delete-mark-btn" data-index="${idx}">Delete</button>
          </li>
        `
      )
      .join('');
  }

  // 4. Available courses
  if (allCourses.length === 0) {
    availableListEl.innerHTML = '<li>No courses loaded from courses.csv.</li>';
  } else {
    availableListEl.innerHTML = allCourses
      .map((c) => {
        const code = c.course_code || c.code || '';
        const isEnrolled = enrolledSet.has(code);
        return `
          <li>
            <a href="./course.html?code=${encodeURIComponent(code)}">
              <strong>${escapeHtml(code)}</strong> — ${escapeHtml(c.title)}
            </a>
            (${escapeHtml(c.department)} &middot; ${escapeHtml(c.credits || c.credit)} Credits)
            ${
              isEnrolled
                ? ' [Enrolled]'
                : `<button type="button" class="enroll-btn" data-code="${escapeHtml(code)}">Enroll</button>`
            }
          </li>
        `;
      })
      .join('');
  }
}

enrolledListEl.addEventListener('click', (event) => {
  const btn = event.target.closest('.drop-btn');
  if (!btn) return;
  const code = btn.dataset.code;
  const data = loadDemoData();
  data.enrolled = data.enrolled.filter((c) => c !== code);
  saveDemoData(data);
  renderDashboard();
});

availableListEl.addEventListener('click', (event) => {
  const btn = event.target.closest('.enroll-btn');
  if (!btn) return;
  const code = btn.dataset.code;
  const data = loadDemoData();
  if (!data.enrolled.includes(code)) {
    data.enrolled.push(code);
    saveDemoData(data);
  }
  renderDashboard();
});

marksForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const course = marksCourseSelect.value;
  if (!course) {
    statusEl.textContent = 'Enroll in a course before saving marks.';
    return;
  }

  const data = loadDemoData();
  data.marks.unshift({
    course,
    exam: marksExamInput.value.trim(),
    obtained: Number(marksObtainedInput.value),
    max: Number(marksMaxInput.value),
    notes: marksNotesInput.value.trim(),
  });
  saveDemoData(data);
  marksForm.reset();
  marksMaxInput.value = '100';
  statusEl.textContent = 'Self-evaluated marks saved (demo mode).';
  renderDashboard();
});

marksListEl.addEventListener('click', (event) => {
  const btn = event.target.closest('.delete-mark-btn');
  if (!btn) return;
  const idx = Number(btn.dataset.index);
  const data = loadDemoData();
  data.marks.splice(idx, 1);
  saveDemoData(data);
  renderDashboard();
});

signoutBtn.addEventListener('click', () => {
  localStorage.removeItem(SESSION_KEY);
  window.location.href = './index.html';
});

async function init() {
  const session = getSession();
  if (!session) {
    window.location.href = './index.html';
    return;
  }

  studentInfoEl.textContent = `Demo Student: ${session.studentId} (${session.email})`;

  try {
    const csvText = await fetchContentText('courses.csv');
    allCourses = parseCsv(csvText);
  } catch (error) {
    statusEl.textContent = error.message;
  }

  renderDashboard();
}

init();

