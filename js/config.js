// Primary host for course PDFs and CSVs (Cloudflare Workers / Pages)
export const CONTENT_BASE_URL = 'https://iam-courses.iam-edu.workers.dev';

// Fallback for fetch() if the primary host does not send CORS headers yet
export const CONTENT_FALLBACK_URL =
  'https://raw.githubusercontent.com/iamregistrar/iam_courses/main';

// GitHub repository for automatic folder/PDF discovery when Structure.csv omits links
export const GITHUB_CONTENT_REPO = 'iamregistrar/iam_courses';
export const GITHUB_CONTENT_BRANCH = 'main';

// Supabase configuration (fill in from Project Settings -> API)
export const SUPABASE_URL = 'https://sevtqxjvflrihiqsxqjv.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNldnRxeGp2ZmxyaWhpcXN4cWp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDY5OTgsImV4cCI6MjExMjY4Mjk5OH0.qAAf79j_Yy1T7DZ5Qv3l7J27Nxumobo7196Y5HlFl84';

export const PROGRAMS = {
  '00': 'High School',
  '01': 'Bachelor of Science in Analytical Machines',
  '10': 'Bachelor of Science in Computer Science',
};
