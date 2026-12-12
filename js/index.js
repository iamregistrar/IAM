import './clock.js';
import { startDemoSession } from './storage.js';
import { isSupabaseConfigured, signInWithStudentId } from './supabase.js';

const loginForm = document.getElementById('login-form');
const idInput = document.getElementById('login-id');
const passwordInput = document.getElementById('login-password');
const loginSubmit = document.getElementById('login-submit');
const loginStatus = document.getElementById('login-status');

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginStatus.textContent = '';

  const studentId = idInput.value.trim();
  const password = passwordInput.value;

  // Pressing Sign In with blank Student ID and Password opens read-only Demo Mode.
  if (!studentId && !password) {
    startDemoSession();
    window.location.href = './dashboard.html';
    return;
  }

  if (!isSupabaseConfigured()) {
    loginStatus.textContent =
      'Supabase is not configured in js/config.js yet. Leave fields blank to open Demo Mode.';
    return;
  }

  loginSubmit.disabled = true;
  loginSubmit.textContent = 'Signing In...';
  try {
    const { profile } = await signInWithStudentId(studentId, password);
    localStorage.removeItem('iam_demo_session');
    window.location.href = profile.role === 'admin' ? './admin.html' : './dashboard.html';
  } catch (error) {
    loginStatus.textContent = error.message || 'Login failed.';
    loginSubmit.disabled = false;
    loginSubmit.textContent = 'Sign In';
  }
});
