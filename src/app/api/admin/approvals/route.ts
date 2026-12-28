import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapPracticalSubmission,
  mapTheoryAttempt,
} from '@/lib/ems-db';

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const url = req.nextUrl;
  const courseId = url.searchParams.get('courseId') || '';
  const statusFilter = url.searchParams.get('status') || '';

  await ensureEmsSchema();
  const sql = getEmsSql();

  const [theoryRows, practicalRows, courses] = await Promise.all([
    user.role === 'admin'
      ? sql`
          SELECT
            t.*,
            u.name AS student_name,
            u.student_id AS enrollment_number,
            c.code AS course_code,
            c.name AS course_name,
            s.code AS subject_code,
            s.name AS subject_name,
            s.passing_marks
          FROM ncit_theory_attempts t
          INNER JOIN ncit_users u ON u.id = t.student_id
          INNER JOIN ncit_courses c ON c.id = t.course_id
          INNER JOIN ncit_subjects s ON s.id = t.subject_id
          WHERE t.status <> 'in_progress'
          ORDER BY COALESCE(t.submitted_at, t.started_at) DESC
        `
      : sql`
          SELECT
            t.*,
            u.name AS student_name,
            u.student_id AS enrollment_number,
            c.code AS course_code,
            c.name AS course_name,
            s.code AS subject_code,
            s.name AS subject_name,
            s.passing_marks
          FROM ncit_theory_attempts t
          INNER JOIN ncit_users u ON u.id = t.student_id
          INNER JOIN ncit_courses c ON c.id = t.course_id
          INNER JOIN ncit_subjects s ON s.id = t.subject_id
          WHERE t.status <> 'in_progress'
            AND (c.created_by = ${user.id} OR s.created_by = ${user.id})
          ORDER BY COALESCE(t.submitted_at, t.started_at) DESC
        `,
    user.role === 'admin'
      ? sql`
          SELECT
            p.*,
            u.name AS student_name,
            u.student_id AS enrollment_number,
            c.code AS course_code,
            c.name AS course_name,
            s.code AS subject_code,
            s.name AS subject_name
          FROM ncit_practical_submissions p
          INNER JOIN ncit_users u ON u.id = p.student_id
          INNER JOIN ncit_courses c ON c.id = p.course_id
          INNER JOIN ncit_subjects s ON s.id = p.subject_id
          ORDER BY COALESCE(p.uploaded_at, p.approved_at) DESC
        `
      : sql`
          SELECT
            p.*,
            u.name AS student_name,
            u.student_id AS enrollment_number,
            c.code AS course_code,
            c.name AS course_name,
            s.code AS subject_code,
            s.name AS subject_name
          FROM ncit_practical_submissions p
          INNER JOIN ncit_users u ON u.id = p.student_id
          INNER JOIN ncit_courses c ON c.id = p.course_id
          INNER JOIN ncit_subjects s ON s.id = p.subject_id
          WHERE (c.created_by = ${user.id} OR s.created_by = ${user.id})
          ORDER BY COALESCE(p.uploaded_at, p.approved_at) DESC
        `,
    user.role === 'admin'
      ? sql`SELECT id, code, name FROM ncit_courses ORDER BY code ASC`
      : sql`
          SELECT DISTINCT c.id, c.code, c.name
          FROM ncit_courses c
          LEFT JOIN ncit_subjects s ON s.course_id = c.id
          WHERE c.created_by = ${user.id} OR s.created_by = ${user.id}
          ORDER BY c.code ASC
        `,
  ]);

  let theory = theoryRows.map((r) => mapTheoryAttempt(r));
  let practical = practicalRows.map((r) => mapPracticalSubmission(r));

  if (courseId) {
    theory = theory.filter((t) => t.courseId === courseId);
    practical = practical.filter((p) => p.courseId === courseId);
  }
  if (statusFilter === 'submitted' || statusFilter === 'approved') {
    theory = theory.filter((t) => t.status === statusFilter);
    practical = practical.filter((p) => p.status === statusFilter);
  }

  return NextResponse.json({
    theory,
    practical,
    courses: courses.map((c) => ({
      id: String(c.id),
      code: String(c.code),
      name: String(c.name),
    })),
  });
}
