import './user-badge.js';
import './transmutation.js';
import { getActiveExamTimer, stopExamTimer } from './storage.js';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const SVG_NS = 'http://www.w3.org/2000/svg';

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

function createWatchSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 120 136');
  svg.setAttribute('class', 'pocket-watch-svg');
  svg.setAttribute('aria-hidden', 'true');

  const cx = 60;
  const cy = 78;

  // Hour tick marks around the dial
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * 30 * Math.PI) / 180;
    const isMajor = i % 3 === 0;
    const rOuter = 42;
    const rInner = isMajor ? 36 : 38.5;
    const x1 = (cx + Math.sin(angle) * rInner).toFixed(2);
    const y1 = (cy - Math.cos(angle) * rInner).toFixed(2);
    const x2 = (cx + Math.sin(angle) * rOuter).toFixed(2);
    const y2 = (cy - Math.cos(angle) * rOuter).toFixed(2);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#182236" stroke-width="${isMajor ? 1.8 : 1}"/>`;
  }).join('');

  svg.innerHTML = `
    <defs>
      <linearGradient id="pw-silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f3f5f8"/>
        <stop offset="50%" stop-color="#b8c0cc"/>
        <stop offset="100%" stop-color="#69727f"/>
      </linearGradient>
      <linearGradient id="pw-brass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#d4b15d"/>
        <stop offset="100%" stop-color="#8b651f"/>
      </linearGradient>
    </defs>

    <!-- Pocket watch bow ring & fluted crown -->
    <ellipse cx="60" cy="12" rx="11" ry="8.5" fill="none" stroke="url(#pw-silver)" stroke-width="3.2"/>
    <rect x="54.5" y="18.5" width="11" height="5.5" rx="1.5" fill="url(#pw-silver)" stroke="#4d5561" stroke-width="0.9"/>
    <rect x="56.5" y="23.5" width="7" height="3.5" fill="url(#pw-brass)" stroke="#5c4314" stroke-width="0.7"/>

    <!-- Silver outer case, brass bezel & enamel dial -->
    <circle cx="${cx}" cy="${cy}" r="52" fill="url(#pw-silver)" stroke="#434b56" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy}" r="47" fill="url(#pw-brass)" stroke="#5c4314" stroke-width="0.9"/>
    <circle cx="${cx}" cy="${cy}" r="44" fill="#fbf7eb" stroke="#8b651f" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="34.5" fill="none" stroke="#c8b998" stroke-width="0.6"/>

    <!-- Subtle State Alchemist Flamel mark on lower dial -->
    <g opacity="0.22" transform="translate(48, 86) scale(0.38)">
      <path d="M25 12L27 6L32 9L37 6L39 12Z" stroke="#8b651f" stroke-width="3" stroke-linejoin="round" fill="none"/>
      <path d="M32 13V56M19 25H45" stroke="#91161e" stroke-width="5" stroke-linecap="round"/>
      <path d="M20 22C13 16 7 18 5 24C10 23 15 24 20 26M44 22C51 16 57 18 59 24C54 23 49 24 44 26" stroke="#8b651f" stroke-width="3.4" stroke-linecap="round" fill="none"/>
      <path d="M27 54C22 49 24 43 32 41C40 39 41 34 32 32C25 30 26 26 32 24" stroke="#182236" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    </g>

    ${ticks}

    <!-- Classical Roman numerals at cardinal points -->
    <text x="${cx}" y="49.5" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-size="6.5" font-weight="700" fill="#182236">XII</text>
    <text x="92" y="80.3" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-size="6.5" font-weight="700" fill="#182236">III</text>
    <text x="${cx}" y="110.5" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-size="6.5" font-weight="700" fill="#182236">VI</text>
    <text x="28" y="80.3" text-anchor="middle" font-family="Cinzel, Georgia, serif" font-size="6.5" font-weight="700" fill="#182236">IX</text>

    <!-- Watch hands (rotated dynamically around 60,78) -->
    <g id="pw-hour-hand">
      <polygon points="58.2,78 60,52 61.8,78 60,84" fill="#182236"/>
    </g>
    <g id="pw-minute-hand">
      <polygon points="58.7,78 60,41 61.3,78 60,86" fill="#182236"/>
    </g>
    <g id="pw-second-hand">
      <line x1="60" y1="89" x2="60" y2="39" stroke="#91161e" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="60" cy="85" r="1.8" fill="#91161e"/>
    </g>

    <circle cx="${cx}" cy="${cy}" r="3.2" fill="url(#pw-brass)" stroke="#182236" stroke-width="0.9"/>
  `;

  return {
    svg,
    hourHand: svg.querySelector('#pw-hour-hand'),
    minuteHand: svg.querySelector('#pw-minute-hand'),
    secondHand: svg.querySelector('#pw-second-hand'),
  };
}

function mountClock() {
  const box = document.createElement('div');
  box.className = 'fixed-clock';
  box.setAttribute('aria-label', 'Pocket watch clock');

  const { svg, hourHand, minuteHand, secondHand } = createWatchSvg();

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
  box.append(svg, dateEl, examEl);

  const update = () => {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();

    const hourDeg = ((hours % 12) + minutes / 60) * 30;
    const minDeg = (minutes + seconds / 60) * 6;
    const secDeg = seconds * 6;

    hourHand.setAttribute('transform', `rotate(${hourDeg.toFixed(2)} 60 78)`);
    minuteHand.setAttribute('transform', `rotate(${minDeg.toFixed(2)} 60 78)`);
    secondHand.setAttribute('transform', `rotate(${secDeg.toFixed(2)} 60 78)`);

    const yyyy = now.getFullYear();
    const mm = pad2(now.getMonth() + 1);
    const dd = pad2(now.getDate());
    const day = DAYS[now.getDay()];
    const digital = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;

    dateEl.textContent = `${day} · ${yyyy}-${mm}-${dd}`;
    box.title = `${day} ${yyyy}-${mm}-${dd} ${digital}`;
    box.setAttribute('aria-label', `Current time ${digital}, ${day} ${yyyy}-${mm}-${dd}`);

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
