import './clock.js';
import { PROGRAMS } from './config.js';
import { getSupabaseClient, isSupabaseConfigured } from './supabase.js';

const registerForm = document.getElementById('register-form');
const nameInput = document.getElementById('reg-name');
const emailInput = document.getElementById('reg-email');
const passwordInput = document.getElementById('reg-password');
const programSelect = document.getElementById('reg-program');
const regSubmit = document.getElementById('reg-submit');
const regStatus = document.getElementById('reg-status');

const checkForm = document.getElementById('check-form');
const checkEmailInput = document.getElementById('check-email');
const checkSubmit = document.getElementById('check-submit');
const checkStatus = document.getElementById('check-status');

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  regStatus.textContent = '';

  if (!isSupabaseConfigured()) {
    regStatus.textContent = 'Supabase is not configured in js/config.js yet.';
    return;
  }

  const fullName = nameInput.value.trim();
  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const programCode = programSelect.value;
  const programName = PROGRAMS[programCode] || programCode;

  if (!fullName || !email || password.length < 6) {
    regStatus.textContent = 'Provide name, valid email, and password (6+ characters).';
    return;
  }

  regSubmit.disabled = true;
  regSubmit.textContent = 'Submitting...';
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          program_code: programCode,
          program: programName,
          role: 'student',
        },
      },
    });
    if (error) throw error;

    if (!data?.user?.id) {
      throw new Error('Could not create applicant account.');
    }

    const { error: appError } = await client.from('applications').insert({
      user_id: data.user.id,
      full_name: fullName,
      email,
      program_code: programCode,
      program: programName,
    });
    if (appError) throw appError;

    // Sign out immediately because the student must wait for admin approval.
    await client.auth.signOut();

    registerForm.reset();
    checkEmailInput.value = email;
    regStatus.textContent =
      'Application submitted. Once an admin approves your application, you will receive a Student ID and can log in.';
  } catch (error) {
    regStatus.textContent = error.message || 'Registration failed.';
  } finally {
    regSubmit.disabled = false;
    regSubmit.textContent = 'Submit Application';
  }
});

checkForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  checkStatus.textContent = '';

  if (!isSupabaseConfigured()) {
    checkStatus.textContent = 'Supabase is not configured in js/config.js yet.';
    return;
  }

  const email = checkEmailInput.value.trim().toLowerCase();
  if (!email) return;

  checkSubmit.disabled = true;
  try {
    const client = getSupabaseClient();
    const { data, error } = await client.rpc('check_application_status', {
      p_email: email,
    });
    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      checkStatus.textContent = 'No application found for that email.';
      return;
    }

    if (row.status === 'pending') {
      checkStatus.textContent = `Status: Pending admin approval (${row.program}).`;
    } else if (row.status === 'rejected') {
      checkStatus.textContent = `Status: Rejected (${row.program}).`;
    } else if (row.status === 'approved') {
      checkStatus.textContent = `Approved! Your Student ID is ${row.generated_student_id}. You can now sign in on the Login page with your Student ID and password.`;
    }
  } catch (error) {
    checkStatus.textContent = error.message || 'Could not check application status.';
  } finally {
    checkSubmit.disabled = false;
  }
});

