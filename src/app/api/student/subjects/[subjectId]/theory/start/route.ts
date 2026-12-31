import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapBankQuestion,
  mapCourse,
  mapSubject,
  mapTheoryAttempt,
  newId,
} from '@/lib/ems-db';
import { resolveSubjectSchedule } from '@/lib/schedule';
import { shuffleArray } from '@/lib/utils';
import { finalizeTheoryAttempt } from '@/lib/theory-grader';
import type { BankQuestion, StudentBankMcq } from '@/lib/ems-types';

function sanitizeBankMcqs(
  mcqs: BankQuestion[],
  questionOrder: string[],
  optionOrderMap: Record<string, string[]>
): StudentBankMcq[] {
  const qMap = new Map(mcqs.map((q) => [q.id, q]));
  const out: StudentBankMcq[] = [];
  for (const id of questionOrder) {
    const q = qMap.get(id);
    if (!q || !q.options) continue;
    const optMap = new Map(q.options.map((o) => [o.id, o]));
    const ord = optionOrderMap[q.id] || q.options.map((o) => o.id);
    const options = ord
      .map((oid) => optMap.get(oid))
      .filter((o): o is { id: string; text: string } => Boolean(o));
    out.push({ id: q.id, prompt: q.prompt, marks: q.marks, options });
  }
  return out;
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const subRows = await sql`SELECT * FROM ncit_subjects WHERE id = ${subjectId}`;
  if (subRows.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }
  const subject = mapSubject(subRows[0]);
  if (subject.examMode === 'practical') {
    return NextResponse.json(
      { error: 'This subject is configured as Practical Exam only.' },
      { status: 403 }
    );
  }

  const enrolled = await sql`
    SELECT id FROM ncit_enrollments
    WHERE student_id = ${user.id} AND course_id = ${subject.courseId}
  `;
  if (enrolled.length === 0) {
    return NextResponse.json({ error: 'You are not enrolled in this course.' }, { status: 403 });
  }

  const courseRows = await sql`SELECT * FROM ncit_courses WHERE id = ${subject.courseId}`;
  const course = mapCourse(courseRows[0]);
  const schedule = resolveSubjectSchedule(course, subject);

  const mcqRows = await sql`
    SELECT * FROM ncit_question_bank WHERE subject_id = ${subjectId} AND type = 'MCQ' ORDER BY created_at ASC
  `;
  const mcqs = mcqRows.map((r) => mapBankQuestion(r));
  if (mcqs.length === 0) {
    return NextResponse.json(
      { error: 'No Theory MCQ questions have been added for this subject yet.' },
      { status: 400 }
    );
  }

  const existingRows = await sql`
    SELECT * FROM ncit_theory_attempts WHERE subject_id = ${subjectId} AND student_id = ${user.id}
  `;

  if (existingRows.length > 0) {
    const existing = mapTheoryAttempt(existingRows[0]);
    if (existing.status === 'in_progress') {
      if (Date.now() >= new Date(existing.expiresAt).getTime()) {
        const finalized = await finalizeTheoryAttempt(existing.id, undefined, true);
        return NextResponse.json({
          course,
          subject,
          schedule,
          attempt: finalized,
          expired: true,
        });
      }
      return NextResponse.json({
        course,
        subject,
        schedule,
        attempt: existing,
        questions: sanitizeBankMcqs(mcqs, existing.questionOrder, existing.optionOrderMap),
      });
    }
    return NextResponse.json({
      course,
      subject,
      schedule,
      attempt: existing,
      alreadySubmitted: true,
    });
  }

  // Enforce strict exam schedule window when enabled on the course
  if (course.enforceSchedule && schedule.windowStatus === 'upcoming') {
    return NextResponse.json(
      {
        error: `This exam has not started yet. Scheduled for ${schedule.examDate} at ${schedule.startTime} (IST).`,
        code: 'EXAM_UPCOMING',
        schedule,
      },
      { status: 403 }
    );
  }
  if (course.enforceSchedule && schedule.windowStatus === 'ended') {
    return NextResponse.json(
      {
        error: `The scheduled exam window closed (${schedule.examDate} ${schedule.startTime} IST, ${schedule.durationMinutes} min).`,
        code: 'EXAM_ENDED',
        schedule,
      },
      { status: 403 }
    );
  }

  const questionOrder = shuffleArray(mcqs.map((q) => q.id));
  const optionOrderMap: Record<string, string[]> = {};
  for (const q of mcqs) {
    if (q.options) {
      optionOrderMap[q.id] = shuffleArray(q.options.map((o) => o.id));
    }
  }
  const totalMarks = mcqs.reduce((s, q) => s + q.marks, 0);
  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + schedule.durationMinutes * 60 * 1000).toISOString();
  const id = newId('th');

  const inserted = await sql`
    INSERT INTO ncit_theory_attempts (
      id, subject_id, course_id, student_id,
      question_order, option_order_map, answers, flagged_question_ids,
      started_at, expires_at, total_questions, total_marks, status
    )
    VALUES (
      ${id}, ${subjectId}, ${course.id}, ${user.id},
      ${JSON.stringify(questionOrder)}::jsonb,
      ${JSON.stringify(optionOrderMap)}::jsonb,
      '[]'::jsonb,
      '[]'::jsonb,
      ${new Date(nowMs).toISOString()},
      ${expiresAt},
      ${mcqs.length},
      ${Math.round(totalMarks * 100) / 100},
      'in_progress'
    )
    RETURNING *
  `;
  const attempt = mapTheoryAttempt(inserted[0]);

  return NextResponse.json(
    {
      course,
      subject,
      schedule,
      attempt,
      questions: sanitizeBankMcqs(mcqs, questionOrder, optionOrderMap),
    },
    { status: 201 }
  );
}
