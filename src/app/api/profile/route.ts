import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapCourse, mapSafeUser } from '@/lib/ems-db';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureEmsSchema();
  const sql = getEmsSql();

  const userRows = await sql`
    SELECT id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
    FROM ncit_users
    WHERE id = ${user.id}
  `;
  if (userRows.length === 0) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  const courses =
    user.role === 'student'
      ? await sql`
          SELECT c.*
          FROM ncit_courses c
          INNER JOIN ncit_enrollments e ON e.course_id = c.id
          WHERE e.student_id = ${user.id}
          ORDER BY c.code ASC
        `
      : [];

  return NextResponse.json({
    user: mapSafeUser(userRows[0]),
    enrolledCourses: courses.map((c) => mapCourse(c)),
  });
}
