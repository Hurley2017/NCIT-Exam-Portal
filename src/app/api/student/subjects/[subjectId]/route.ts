import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapBankQuestion,
  mapCourse,
  mapPracticalSubmission,
  mapSubject,
  mapTheoryAttempt,
} from '@/lib/ems-db';
import { resolveSubjectSchedule } from '@/lib/schedule';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const subRows = await sql`
    SELECT
      s.*,
      (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_count,
      (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'PRACTICAL') AS practical_count,
      (SELECT COALESCE(SUM(q.marks), 0)::float FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_total_marks
    FROM ncit_subjects s
    WHERE s.id = ${subjectId}
  `;
  if (subRows.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }
  const subject = mapSubject(subRows[0]);

  const enrolled = await sql`
    SELECT id FROM ncit_enrollments
    WHERE student_id = ${user.id} AND course_id = ${subject.courseId}
  `;
  if (enrolled.length === 0) {
    return NextResponse.json({ error: 'You are not enrolled in this course.' }, { status: 403 });
  }

  const [courseRows, practicalItems, theoryRows, pracSubRows] = await Promise.all([
    sql`SELECT * FROM ncit_courses WHERE id = ${subject.courseId}`,
    sql`
      SELECT id, subject_id, type, prompt, marks, attachment_pathname, attachment_name, attachment_size, attachment_type, created_at, updated_at
      FROM ncit_question_bank
      WHERE subject_id = ${subjectId} AND type = 'PRACTICAL'
      ORDER BY created_at ASC
    `,
    sql`
      SELECT * FROM ncit_theory_attempts
      WHERE subject_id = ${subjectId} AND student_id = ${user.id}
    `,
    sql`
      SELECT * FROM ncit_practical_submissions
      WHERE subject_id = ${subjectId} AND student_id = ${user.id}
    `,
  ]);

  const course = mapCourse(courseRows[0]);
  return NextResponse.json({
    course,
    subject,
    schedule: resolveSubjectSchedule(course, subject),
    practicalItems: practicalItems.map((q) => mapBankQuestion(q)),
    theoryAttempt: theoryRows[0] ? mapTheoryAttempt(theoryRows[0]) : null,
    practicalSubmission: pracSubRows[0] ? mapPracticalSubmission(pracSubRows[0]) : null,
  });
}
