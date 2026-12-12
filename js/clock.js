const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatParts(date) {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  const day = DAYS[date.getDay()];

  // getTimezoneOffset() is minutes behind UTC (e.g. -360 for +06:00)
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

  box.append(timeEl, dateEl);

  const update = () => {
    const parts = formatParts(new Date());
    timeEl.textContent = parts.time;
    dateEl.textContent = parts.date;
  };

  update();
  document.body.appendChild(box);
  setInterval(update, 1000);
}

mountClock();
