import './clock.js';
import { escapeHtml } from './csv.js';
import {
  getSupabaseClient,
  getSupabaseSessionAndProfile,
  isSupabaseConfigured,
  signOutSupabase,
} from './supabase.js';

const adminInfo = document.getElementById('admin-info');
const signoutBtn = document.getElementById('signout-btn');
const statusEl = document.getElementById('admin-status');
const contentEl = document.getElementById('admin-content');
const appsList = document.getElementById('applications-list');
const studentsTbody = document.getElementById('students-tbody');

async function loadApplications() {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('applications')
    .select('id, full_name, email, program, status, generated_student_id, created_at')
    .order('created_at', { ascending: false });

  if (error) throw error;

  if (!data || data.length === 0) {
    appsList.innerHTML = '<li>No applications submitted yet.</li>';
    return;
  }

  appsList.innerHTML = data
    .map((app) => {
      const idNote = app.generated_student_id
        ? ` — Assigned ID: <strong>${escapeHtml(app.generated_student_id)}</strong>`
        : '';

      return `
        <li>
          <p>
            <strong>${escapeHtml(app.full_name)}</strong> (${escapeHtml(app.email)})<br>
            ${escapeHtml(app.program)} &middot; Status: ${escapeHtml(app.status.toUpperCase())}${idNote}
          </p>
          ${
            app.status === 'pending'
              ? `<p>
                  <button type="button" class="approve-btn" data-id="${escapeHtml(app.id)}">Approve</button>
                  <button type="button" class="reject-btn" data-id="${escapeHtml(app.id)}">Reject</button>
                </p>`
              : ''
          }
        </li>
      `;
    })
    .join('');
}

async function loadStudents() {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('profiles')
    .select('student_id, full_name, email, program')
    .eq('role', 'student')
    .eq('approved', true)
    .order('student_id', { ascending: true });

  if (error) throw error;

  if (!data || data.length === 0) {
    studentsTbody.innerHTML = '<tr><td colspan="4">No approved students yet.</td></tr>';
    return;
  }

  studentsTbody.innerHTML = data
    .map(
      (s) => `
        <tr>
          <td>${escapeHtml(s.student_id || '')}</td>
          <td>${escapeHtml(s.full_name || '')}</td>
          <td>${escapeHtml(s.email || '')}</td>
          <td>${escapeHtml(s.program || '')}</td>
        </tr>
      `
    )
    .join('');
}

appsList.addEventListener('click', async (event) => {
  const approveBtn = event.target.closest('.approve-btn');
  const rejectBtn = event.target.closest('.reject-btn');
  const client = getSupabaseClient();

  if (approveBtn) {
    statusEl.textContent = '';
    approveBtn.disabled = true;
    try {
      const { data: studentId, error } = await client.rpc('approve_application', {
        p_app_id: approveBtn.dataset.id,
      });
      if (error) throw error;
      statusEl.textContent = `Approved! Generated Student ID: ${studentId}`;
      await Promise.all([loadApplications(), loadStudents()]);
    } catch (error) {
      statusEl.textContent = error.message || 'Approval failed.';
      approveBtn.disabled = false;
    }
    return;
  }

  if (rejectBtn) {
    statusEl.textContent = '';
    rejectBtn.disabled = true;
    try {
      const { error } = await client.rpc('reject_application', {
        p_app_id: rejectBtn.dataset.id,
      });
      if (error) throw error;
      statusEl.textContent = 'Application rejected.';
      await loadApplications();
    } catch (error) {
      statusEl.textContent = error.message || 'Rejection failed.';
      rejectBtn.disabled = false;
    }
  }
});

signoutBtn.addEventListener('click', async () => {
  await signOutSupabase();
  window.location.href = './index.html';
});

async function init() {
  if (!isSupabaseConfigured()) {
    statusEl.textContent = 'Supabase is not configured in js/config.js.';
    return;
  }

  try {
    const { user, profile } = await getSupabaseSessionAndProfile();
    if (!user || !profile || profile.role !== 'admin') {
      window.location.href = './index.html';
      return;
    }

    adminInfo.textContent = `Signed in as ${profile.student_id || 'admin'} (${profile.email})`;
    contentEl.hidden = false;
    await Promise.all([loadApplications(), loadStudents()]);
  } catch (error) {
    statusEl.textContent = error.message || 'Could not load admin panel.';
  }
}

init();

