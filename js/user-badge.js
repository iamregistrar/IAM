import { getActiveSession } from './storage.js';

async function mountUserBadge() {
  if (document.querySelector('.top-user-badge')) return;

  let session = null;
  try {
    session = await getActiveSession();
  } catch {
    return;
  }

  if (!session) return;

  const link = document.createElement('a');
  link.className = 'top-user-badge no-print';
  link.href = session.role === 'admin' ? './admin.html' : './dashboard.html';

  const hasSeparateId =
    session.studentId &&
    session.name &&
    session.name.toLowerCase() !== session.studentId.toLowerCase();

  link.textContent = hasSeparateId
    ? `${session.name} (${session.studentId})`
    : session.name || session.studentId || 'Student';
  link.title =
    session.role === 'admin' ? 'Go to Admin Panel' : 'Go to Student Dashboard';

  document.body.classList.add('has-top-user-badge');
  document.body.appendChild(link);
}

mountUserBadge();

