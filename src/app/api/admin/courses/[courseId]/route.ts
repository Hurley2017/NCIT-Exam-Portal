import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapCourse, mapSubject } from '@/lib/ems-db';
import { deletePrivateBlob } from '@/lib/storage';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { courseId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const courses = await sql`
    SELECT
      c.*,
      u.name AS created_by_name,
      u.login_id AS created_by_login_id,
      (SELECT COUNT(*)::int FROM ncit_enrollments e WHERE e.course_id = c.id) AS enrollment_count
    FROM ncit_courses c
    LEFT JOIN ncit_users u ON u.id = c.created_by
    WHERE c.id = ${courseId}
  `;
  if (courses.length === 0) {
    return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  }
  const course = mapCourse(courses[0]);
  const ownsCourse = user.role === 'admin' || course.createdBy === user.id;

  const subjects = await sql`
    SELECT
      s.*,
      u.name AS created_by_name,
      (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_count,
      (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'PRACTICAL') AS practical_count,
      (SELECT COALESCE(SUM(q.marks), 0)::float FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_total_marks
    FROM ncit_subjects s
    LEFT JOIN ncit_users u ON u.id = s.created_by
    WHERE s.course_id = ${courseId}
    ORDER BY s.code ASC
  `;

  return NextResponse.json({
    course: { ...course, canEdit: ownsCourse },
    subjects: subjects.map((s) => {
      const sub = mapSubject(s);
      return {
        ...sub,
        canEdit: ownsCourse || sub.createdBy === user.id,
      };
    }),
  });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { courseId } = await context.params;
  try {
    const body = await req.json();
    await ensureEmsSchema();
    const sql = getEmsSql();

    const existing = await sql`SELECT * FROM ncit_courses WHERE id = ${courseId}`;
    if (existing.length === 0) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }
    const curr = mapCourse(existing[0]);
    if (user.role !== 'admin' && curr.createdBy !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You can only edit courses you created.' },
        { status: 403 }
      );
    }

    const name = body.name !== undefined ? String(body.name).trim().slice(0, 140) || curr.name : curr.name;
    const description =
      body.description !== undefined
        ? String(body.description).trim().slice(0, 1000) || null
        : curr.description ?? null;
    const examDate =
      body.examDate !== undefined ? (body.examDate ? String(body.examDate).slice(0, 10) : null) : curr.examDate ?? null;
    const startTime =
      body.startTime !== undefined ? (body.startTime ? String(body.startTime).slice(0, 5) : null) : curr.startTime ?? null;
    const durationMinutes =
      body.durationMinutes !== undefined
        ? Math.max(5, Math.min(480, Number(body.durationMinutes) || curr.durationMinutes))
        : curr.durationMinutes;
    const enforceSchedule =
      body.enforceSchedule !== undefined
        ? Boolean(body.enforceSchedule)
        : Boolean(curr.enforceSchedule ?? true);
    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : curr.isActive;
    const now = new Date().toISOString();

    const updated = await sql`
      UPDATE ncit_courses
      SET
        name = ${name},
        description = ${description},
        exam_date = ${examDate},
        start_time = ${startTime},
        duration_minutes = ${durationMinutes},
        enforce_schedule = ${enforceSchedule},
        is_active = ${isActive},
        updated_at = ${now}
      WHERE id = ${courseId}
      RETURNING *
    `;

    return NextResponse.json({ course: mapCourse(updated[0]) });
  } catch {
    return NextResponse.json({ error: 'Unable to update course.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { courseId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const existingCourse = await sql`SELECT created_by FROM ncit_courses WHERE id = ${courseId}`;
  if (existingCourse.length === 0) {
    return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  }
  if (user.role !== 'admin' && String(existingCourse[0].created_by) !== user.id) {
    return NextResponse.json(
      { error: 'Forbidden — You can only delete courses you created.' },
      { status: 403 }
    );
  }

  // Gather any Blob attachments to clean up before cascading delete
  const qbFiles = await sql`
    SELECT q.attachment_pathname FROM ncit_question_bank q
    INNER JOIN ncit_subjects s ON s.id = q.subject_id
    WHERE s.course_id = ${courseId} AND q.attachment_pathname IS NOT NULL
  `;
  const subFiles = await sql`
    SELECT file_pathname FROM ncit_practical_submissions
    WHERE course_id = ${courseId} AND file_pathname IS NOT NULL
  `;

  const deleted = await sql`DELETE FROM ncit_courses WHERE id = ${courseId} RETURNING id`;
  if (deleted.length === 0) {
    return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  }

  for (const f of qbFiles) await deletePrivateBlob(String(f.attachment_pathname));
  for (const f of subFiles) await deletePrivateBlob(String(f.file_pathname));

  return NextResponse.json({ ok: true });
}
