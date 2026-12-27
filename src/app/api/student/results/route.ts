import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapPracticalSubmission,
  mapTheoryAttempt,
} from '@/lib/ems-db';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await ensureEmsSchema();
  const sql = getEmsSql();

  const [theoryRows, practicalRows] = await Promise.all([
    sql`
      SELECT t.*, c.code AS course_code, c.name AS course_name, s.code AS subject_code, s.name AS subject_name, s.passing_marks
      FROM ncit_theory_attempts t
      INNER JOIN ncit_courses c ON c.id = t.course_id
      INNER JOIN ncit_subjects s ON s.id = t.subject_id
      WHERE t.student_id = ${user.id} AND t.status <> 'in_progress'
      ORDER BY COALESCE(t.approved_at, t.submitted_at) DESC
    `,
    sql`
      SELECT p.*, c.code AS course_code, c.name AS course_name, s.code AS subject_code, s.name AS subject_name
      FROM ncit_practical_submissions p
      INNER JOIN ncit_courses c ON c.id = p.course_id
      INNER JOIN ncit_subjects s ON s.id = p.subject_id
      WHERE p.student_id = ${user.id}
      ORDER BY COALESCE(p.approved_at, p.uploaded_at) DESC
    `,
  ]);

  return NextResponse.json({
    theory: theoryRows.map((r) => mapTheoryAttempt(r)),
    practical: practicalRows.map((r) => mapPracticalSubmission(r)),
  });
}
