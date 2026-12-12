import {
  getSupabaseClient,
  getSupabaseSessionAndProfile,
  isSupabaseConfigured,
  signOutSupabase,
} from './supabase.js';

const DEMO_SESSION_KEY = 'iam_demo_session';
const EXAM_TIMER_KEY = 'iam_active_exam';

// Read-only sample data for Demo Mode
const DEMO_SEED = {
  enrolled: ['CS 201', 'MATH 102'],
  grades: {
    'CS 201': {
      'Exam:1': { obtained: 22, max: 25 },
      'Assignment:1': { obtained: 90, max: 100 },
    },
  },
};

export function startDemoSession() {
  const session = {
    mode: 'demo',
    studentId: 'DEMO-001',
    name: 'Demo Student',
    email: 'demo@iam.edu',
    program: 'Bachelors at Analytical Machines',
    role: 'student',
  };
  localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session));
  return session;
}

export function getDemoSession() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}

export async function getActiveSession() {
  if (isSupabaseConfigured()) {
    try {
      const { user, profile } = await getSupabaseSessionAndProfile();
      if (user && profile) {
        return {
          mode: 'normal',
          userId: user.id,
          studentId: profile.student_id || 'student',
          name: profile.full_name || profile.student_id || 'Student',
          email: profile.email || user.email || '',
          program: profile.program || 'Bachelors at Analytical Machines',
          role: profile.role || 'student',
        };
      }
    } catch {
      // Fall back to demo session check if Supabase lookup fails
    }
  }
  return getDemoSession();
}

export async function signOutAll() {
  localStorage.removeItem(DEMO_SESSION_KEY);
  await signOutSupabase();
}

export async function loadStudentData(session) {
  if (!session || session.mode === 'demo') {
    return DEMO_SEED;
  }

  const client = getSupabaseClient();
  const [enrollRes, gradesRes] = await Promise.all([
    client
      .from('enrollments')
      .select('course_code')
      .eq('user_id', session.userId)
      .order('created_at', { ascending: true }),
    client
      .from('item_grades')
      .select('course_code, item_key, obtained, max')
      .eq('user_id', session.userId),
  ]);

  if (enrollRes.error) throw enrollRes.error;
  if (gradesRes.error) throw gradesRes.error;

  const grades = {};
  for (const row of gradesRes.data || []) {
    if (!grades[row.course_code]) {
      grades[row.course_code] = {};
    }
    grades[row.course_code][row.item_key] = {
      obtained: Number(row.obtained),
      max: Number(row.max),
    };
  }

  return {
    enrolled: (enrollRes.data || []).map((r) => r.course_code),
    grades,
  };
}

export async function enrollInCourse(session, courseCode) {
  if (!session || session.mode === 'demo') {
    throw new Error('Demo mode is read-only. Sign in with a Student ID to enroll.');
  }
  const client = getSupabaseClient();
  const { error } = await client.from('enrollments').insert({
    user_id: session.userId,
    course_code: courseCode,
  });
  if (error) throw error;
}

export async function dropCourse(session, courseCode) {
  if (!session || session.mode === 'demo') {
    throw new Error('Demo mode is read-only. Sign in with a Student ID to drop courses.');
  }
  const client = getSupabaseClient();
  const { error } = await client
    .from('enrollments')
    .delete()
    .eq('user_id', session.userId)
    .eq('course_code', courseCode);
  if (error) throw error;
}

export async function saveItemGrade(session, courseCode, itemKey, { obtained, max }) {
  if (!session || session.mode === 'demo') {
    throw new Error('Demo mode is read-only. Sign in with a Student ID to save grades.');
  }
  const client = getSupabaseClient();
  const { error } = await client.from('item_grades').upsert(
    {
      user_id: session.userId,
      course_code: courseCode,
      item_key: itemKey,
      obtained,
      max,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,course_code,item_key' }
  );
  if (error) throw error;
}

export function percentageToGpa(pct) {
  if (pct >= 90) return 4.0;
  if (pct >= 85) return 3.75;
  if (pct >= 80) return 3.5;
  if (pct >= 75) return 3.25;
  if (pct >= 70) return 3.0;
  if (pct >= 65) return 2.75;
  if (pct >= 60) return 2.5;
  if (pct >= 55) return 2.25;
  if (pct >= 50) return 2.0;
  return 0.0;
}

export function computeCourseGrade(gradesMap, courseCode) {
  const entries = Object.values(gradesMap?.[courseCode] || {});
  if (entries.length === 0) {
    return null;
  }

  let totalObtained = 0;
  let totalMax = 0;
  for (const item of entries) {
    const max = Number(item.max || 0);
    const obtained = Number(item.obtained || 0);
    if (max > 0) {
      totalObtained += obtained;
      totalMax += max;
    }
  }

  if (totalMax <= 0) {
    return null;
  }

  const pct = (totalObtained / totalMax) * 100;
  return {
    percentage: pct,
    gpa: percentageToGpa(pct),
    gradedCount: entries.length,
  };
}

export function summarizeEnrollments(studentData, allCourses) {
  let creditsAcquired = 0;
  let weightedGpa = 0;
  let gradedCredits = 0;

  const rows = (studentData.enrolled || []).map((code) => {
    const info = allCourses.find((c) => (c.course_code || c.code) === code);
    const title = info ? info.title : code;
    const credit = info ? Number(info.credits || info.credit || 0) : 0;
    const gradeInfo = computeCourseGrade(studentData.grades, code);

    if (gradeInfo) {
      gradedCredits += credit;
      weightedGpa += credit * gradeInfo.gpa;
      if (gradeInfo.gpa > 0) {
        creditsAcquired += credit;
      }
    }

    return { code, title, credit, gradeInfo };
  });

  return {
    rows,
    creditsAcquired,
    overallGpa: gradedCredits > 0 ? weightedGpa / gradedCredits : null,
  };
}

export function getActiveExamTimer() {
  try {
    return JSON.parse(localStorage.getItem(EXAM_TIMER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function startExamTimer({ courseCode, examCode, durationHours }) {
  const hours = Number(durationHours);
  const durationMs = Number.isFinite(hours) && hours > 0 ? Math.round(hours * 3600 * 1000) : 0;
  const now = Date.now();
  const timer = {
    courseCode,
    examCode,
    startedAt: now,
    endsAt: durationMs > 0 ? now + durationMs : null,
  };
  localStorage.setItem(EXAM_TIMER_KEY, JSON.stringify(timer));
  window.dispatchEvent(new Event('iam-exam-timer-change'));
  return timer;
}

export function stopExamTimer() {
  localStorage.removeItem(EXAM_TIMER_KEY);
  window.dispatchEvent(new Event('iam-exam-timer-change'));
}
