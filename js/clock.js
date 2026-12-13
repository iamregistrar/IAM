import './user-badge.js';
import { getActiveExamTimer, stopExamTimer } from './storage.js';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDurationMs(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = pad2(Math.floor(totalSec / 3600));
  const m = pad2(Math.floor((totalSec % 3600) / 60));
  const s = pad2(totalSec % 60);
  return `${h}:${m}:${s}`;
}

function formatParts(date) {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  const day = DAYS[date.getDay()];

  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const tzH = pad2(Math.floor(absMin / 60));
  const tzM = pad2(absMin % 60);

  return {
    time: `${hh}:${min}:${ss}`,
    date: `${day} · ${yyyy}-${mm}-${dd} · UTC${sign}${tzH}:${tzM}`,
  };
}

function mountClock() {
  const box = document.createElement('div');
  box.className = 'fixed-clock';
  box.setAttribute('aria-label', 'Current time');

  const timeEl = document.createElement('div');
  timeEl.className = 'fixed-clock-time';

  const dateEl = document.createElement('div');
  dateEl.className = 'fixed-clock-date';

  const examEl = document.createElement('div');
  examEl.className = 'fixed-clock-exam';
  examEl.hidden = true;

  const examLabelEl = document.createElement('span');
  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.textContent = 'End';
  stopBtn.className = 'exam-stop-btn';
  stopBtn.addEventListener('click', () => {
    stopExamTimer();
  });

  examEl.append(examLabelEl, stopBtn);
  box.append(timeEl, dateEl, examEl);

  const update = () => {
    const now = new Date();
    const parts = formatParts(now);
    timeEl.textContent = parts.time;
    dateEl.textContent = parts.date;

    const timer = getActiveExamTimer();
    if (!timer) {
      examEl.hidden = true;
      return;
    }

    examEl.hidden = false;
    if (timer.endsAt) {
      const remaining = timer.endsAt - Date.now();
      const clockText = remaining > 0 ? formatDurationMs(remaining) : 'TIME UP';
      examLabelEl.textContent = `${timer.courseCode} · ${timer.examCode} — ${clockText} `;
    } else {
      const elapsed = Date.now() - timer.startedAt;
      examLabelEl.textContent = `${timer.courseCode} · ${timer.examCode} — ${formatDurationMs(elapsed)} `;
    }
  };

  update();
  document.body.appendChild(box);
  setInterval(update, 1000);
  window.addEventListener('iam-exam-timer-change', update);
}

mountClock();
