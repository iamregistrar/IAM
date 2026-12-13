# IAM Supabase Setup

1. Create a project in [Supabase](https://supabase.com) and run [`supabase/schema.sql`](supabase/schema.sql) in the **SQL Editor**. (This also creates the `blog_posts` table and `blog-images` Storage bucket for student blogs and picture uploads.)
2. In **Authentication → Providers → Email**, turn **OFF** **Confirm email** so students can register on `register.html` and log in immediately once approved (and to avoid Supabase's 2 emails/hour free SMTP limit).
3. Copy your **Project URL** (e.g. `https://<ref>.supabase.co`, without `/rest/v1/`) and **Anon / Publishable Key** into `js/config.js`:
   ```js
   export const SUPABASE_URL = 'https://YOUR_REF.supabase.co';
   export const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY';
   ```
4. Create your Admin account in **Authentication → Users → Add user** (e.g. your admin email + password, with **Auto Confirm User** checked), then promote it in the **SQL Editor**:
   ```sql
   update public.profiles
   set student_id = 'admin',
       role = 'admin',
       approved = true,
       full_name = 'IAM Administrator'
   where email = 'registrar-office-iam@gmail.com';
   ```
   You can then sign in on `index.html` with `Student ID: admin` and your password to open `admin.html` and approve student applications.

