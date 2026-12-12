import './clock.js';

const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('login-email');
const passwordInput = document.getElementById('login-password');
const loginStatus = document.getElementById('login-status');

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  // Clicking Sign In with blank fields (or before Supabase is wired) opens Demo Mode.
  if (!email && !password) {
    localStorage.setItem(
      'iam_demo_session',
      JSON.stringify({ mode: 'demo', studentId: 'DEMO-001', email: 'demo@iam.edu' })
    );
    window.location.href = './dashboard.html';
    return;
  }

  loginStatus.textContent = 'Starting demo session...';
  localStorage.setItem(
    'iam_demo_session',
    JSON.stringify({ mode: 'demo', studentId: 'DEMO-001', email: email || 'demo@iam.edu' })
  );
  window.location.href = './dashboard.html';
});
