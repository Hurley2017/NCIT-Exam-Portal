import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapCourse,
  mapPracticalSubmission,
  mapSubject,
  mapTheoryAttempt,
} from '@/lib/ems-db';
import { resolveSubjectSchedule } from '@/lib/schedule';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await ensureEmsSchema();
  const sql = getEmsSql();

  const courseRows = await sql`
    SELECT c.*
    FROM ncit_courses c
    INNER JOIN ncit_enrollments e ON e.course_id = c.id
    WHERE e.student_id = ${user.id} AND c.is_active = TRUE
    ORDER BY c.code ASC
  `;
  const courses = courseRows.map((r) => mapCourse(r));

  if (courses.length === 0) {
    return NextResponse.json({ courses: [] });
  }

  const [subjectRows, theoryRows, pracRows] = await Promise.all([
    sql`
      SELECT
        s.*,
        (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_count,
        (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'PRACTICAL') AS practical_count,
        (SELECT COALESCE(SUM(q.marks), 0)::float FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_total_marks
      FROM ncit_subjects s
      ORDER BY s.code ASC
    `,
    sql`SELECT * FROM ncit_theory_attempts WHERE student_id = ${user.id}`,
    sql`SELECT * FROM ncit_practical_submissions WHERE student_id = ${user.id}`,
  ]);

  const theoryBySub = new Map(
    theoryRows.map((r) => {
      const t = mapTheoryAttempt(r);
      return [t.subjectId, t];
    })
  );
  const pracBySub = new Map(
    pracRows.map((r) => {
      const p = mapPracticalSubmission(r);
      return [p.subjectId, p];
    })
  );

  const payload = courses.map((c) => {
    const subs = subjectRows
      .filter((sr) => String(sr.course_id) === c.id)
      .map((sr) => {
        const s = mapSubject(sr);
        return {
          ...s,
          schedule: resolveSubjectSchedule(c, s),
          theoryAttempt: theoryBySub.get(s.id) || null,
          practicalSubmission: pracBySub.get(s.id) || null,
        };
      });
    return { ...c, subjects: subs };
  });

  return NextResponse.json({ courses: payload });
}
