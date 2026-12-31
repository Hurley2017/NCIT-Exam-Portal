import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapBankQuestion,
  mapCourse,
  mapSubject,
} from '@/lib/ems-db';
import { deletePrivateBlob } from '@/lib/storage';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const subjects = await sql`SELECT * FROM ncit_subjects WHERE id = ${subjectId}`;
  if (subjects.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }
  const subject = mapSubject(subjects[0]);

  const courses = await sql`
    SELECT c.*, u.name AS created_by_name, u.login_id AS created_by_login_id
    FROM ncit_courses c
    LEFT JOIN ncit_users u ON u.id = c.created_by
    WHERE c.id = ${subject.courseId}
  `;
  const course = courses[0] ? mapCourse(courses[0]) : null;
  const ownsSubjectOrCourse =
    user.role === 'admin' ||
    subject.createdBy === user.id ||
    (course ? course.createdBy === user.id : false);

  const questions = await sql`
    SELECT * FROM ncit_question_bank WHERE subject_id = ${subjectId} ORDER BY created_at ASC
  `;

  return NextResponse.json({
    subject: { ...subject, canEdit: ownsSubjectOrCourse },
    course: course ? { ...course, canEdit: user.role === 'admin' || course.createdBy === user.id } : null,
    questions: questions.map((q) => {
      const bq = mapBankQuestion(q);
      return {
        ...bq,
        canEdit: ownsSubjectOrCourse || bq.createdBy === user.id,
      };
    }),
  });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  try {
    const body = await req.json();
    await ensureEmsSchema();
    const sql = getEmsSql();

    const rows = await sql`
      SELECT s.*, c.created_by AS course_created_by
      FROM ncit_subjects s
      INNER JOIN ncit_courses c ON c.id = s.course_id
      WHERE s.id = ${subjectId}
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
    }
    const curr = mapSubject(rows[0]);
    const courseOwner = String(rows[0].course_created_by || '');
    if (user.role !== 'admin' && curr.createdBy !== user.id && courseOwner !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You can only edit subjects you created.' },
        { status: 403 }
      );
    }

    const name = body.name !== undefined ? String(body.name).trim().slice(0, 140) || curr.name : curr.name;
    const examMode =
      body.examMode === 'theory' || body.examMode === 'practical' || body.examMode === 'both'
        ? body.examMode
        : curr.examMode ?? 'both';
    const totalMarks =
      body.totalMarks !== undefined
        ? Math.max(1, Math.min(500, Number(body.totalMarks) || curr.totalMarks))
        : curr.totalMarks;
    const passingMarks =
      body.passingMarks !== undefined
        ? Math.max(0, Math.min(totalMarks, Number(body.passingMarks) || 0))
        : Math.min(curr.passingMarks, totalMarks);
    const practicalMaxMarks =
      body.practicalMaxMarks !== undefined
        ? Math.max(0, Math.min(200, Number(body.practicalMaxMarks) || 0))
        : curr.practicalMaxMarks;
    const practicalInstructions =
      body.practicalInstructions !== undefined
        ? String(body.practicalInstructions).trim().slice(0, 2000) || null
        : curr.practicalInstructions ?? null;
    const overrideExamDate =
      body.overrideExamDate !== undefined
        ? body.overrideExamDate
          ? String(body.overrideExamDate).slice(0, 10)
          : null
        : curr.overrideExamDate ?? null;
    const overrideStartTime =
      body.overrideStartTime !== undefined
        ? body.overrideStartTime
          ? String(body.overrideStartTime).slice(0, 5)
          : null
        : curr.overrideStartTime ?? null;
    const overrideDurationMinutes =
      body.overrideDurationMinutes !== undefined
        ? body.overrideDurationMinutes && Number(body.overrideDurationMinutes) > 0
          ? Math.max(5, Math.min(480, Number(body.overrideDurationMinutes)))
          : null
        : curr.overrideDurationMinutes ?? null;
    const now = new Date().toISOString();

    const updated = await sql`
      UPDATE ncit_subjects
      SET
        name = ${name},
        exam_mode = ${examMode},
        total_marks = ${totalMarks},
        passing_marks = ${passingMarks},
        practical_max_marks = ${practicalMaxMarks},
        practical_instructions = ${practicalInstructions},
        override_exam_date = ${overrideExamDate},
        override_start_time = ${overrideStartTime},
        override_duration_minutes = ${overrideDurationMinutes},
        updated_at = ${now}
      WHERE id = ${subjectId}
      RETURNING *
    `;

    return NextResponse.json({ subject: mapSubject(updated[0]) });
  } catch {
    return NextResponse.json({ error: 'Unable to update subject.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const existing = await sql`
    SELECT s.created_by, c.created_by AS course_created_by
    FROM ncit_subjects s
    INNER JOIN ncit_courses c ON c.id = s.course_id
    WHERE s.id = ${subjectId}
  `;
  if (existing.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }
  if (
    user.role !== 'admin' &&
    String(existing[0].created_by || '') !== user.id &&
    String(existing[0].course_created_by || '') !== user.id
  ) {
    return NextResponse.json(
      { error: 'Forbidden — You can only delete subjects you created.' },
      { status: 403 }
    );
  }

  const qbFiles = await sql`
    SELECT attachment_pathname FROM ncit_question_bank
    WHERE subject_id = ${subjectId} AND attachment_pathname IS NOT NULL
  `;
  const subFiles = await sql`
    SELECT file_pathname FROM ncit_practical_submissions
    WHERE subject_id = ${subjectId} AND file_pathname IS NOT NULL
  `;

  const deleted = await sql`DELETE FROM ncit_subjects WHERE id = ${subjectId} RETURNING id`;
  if (deleted.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }

  for (const f of qbFiles) await deletePrivateBlob(String(f.attachment_pathname));
  for (const f of subFiles) await deletePrivateBlob(String(f.file_pathname));

  return NextResponse.json({ ok: true });
}
