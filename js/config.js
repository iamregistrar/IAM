// Primary host for course PDFs and CSVs (Cloudflare Workers / Pages)
export const CONTENT_BASE_URL = 'https://iam-courses.iam-edu.workers.dev';

// Fallback for fetch() if the primary host does not send CORS headers yet
export const CONTENT_FALLBACK_URL =
  'https://raw.githubusercontent.com/iamregistrar/iam_courses/main';

// Supabase configuration (fill in from Project Settings -> API)
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export const PROGRAMS = {
  '01': 'Bachelor of Science in Analytical Machines',
  '10': 'Bachelor of Science in Computer Science',
};
