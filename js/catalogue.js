import './clock.js';
import { escapeHtml, fetchContentText, parseCsv } from './csv.js';

const statusEl = document.getElementById('catalogue-status');
const sectionsEl = document.getElementById('catalogue-sections');

async function loadCatalogue() {
  try {
    const csvText = await fetchContentText('courses.csv');
    const courses = parseCsv(csvText);

    if (courses.length === 0) {
      statusEl.textContent = 'No courses found in courses.csv.';
      return;
    }

    // Group courses by department
    const byDepartment = new Map();
    for (const course of courses) {
      const dept = course.department || 'General';
      if (!byDepartment.has(dept)) {
        byDepartment.set(dept, []);
      }
      byDepartment.get(dept).push(course);
    }

    // Sort departments alphabetically, and courses by course_code within each department
    const sortedDepts = Array.from(byDepartment.keys()).sort((a, b) =>
      a.localeCompare(b)
    );

    sectionsEl.innerHTML = sortedDepts
      .map((dept) => {
        const items = byDepartment
          .get(dept)
          .sort((a, b) =>
            (a.course_code || a.code || '').localeCompare(b.course_code || b.code || '')
          );

        const listHtml = items
          .map((course) => {
            const rawCode = course.course_code || course.code || '';
            const credits = course.credits || course.credit || '';
            return `
              <li>
                <a href="./course.html?code=${encodeURIComponent(rawCode)}">
                  <strong>${escapeHtml(rawCode)}</strong> — ${escapeHtml(course.title)}
                </a>
                (${escapeHtml(credits)} Credits)
              </li>
            `;
          })
          .join('');

        return `
          <section>
            <h2>${escapeHtml(dept)}</h2>
            <ul>${listHtml}</ul>
          </section>
        `;
      })
      .join('');
  } catch (error) {
    statusEl.textContent = error.message;
  }
}

loadCatalogue();

