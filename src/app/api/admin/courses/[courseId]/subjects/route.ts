import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapSubject, newId } from '@/lib/ems-db';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ courseId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { courseId } = await context.params;
  try {
    const body = await req.json();
    const code = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    const name = String(body.name || '').trim().slice(0, 140);
    const examMode =
      body.examMode === 'theory' || body.examMode === 'practical'
        ? body.examMode
        : 'both';
    const totalMarks = Math.max(1, Math.min(500, Number(body.totalMarks) || 100));
    const passingMarks = Math.max(0, Math.min(totalMarks, Number(body.passingMarks) || Math.ceil(totalMarks * 0.4)));
    const practicalMaxMarks = Math.max(0, Math.min(200, Number(body.practicalMaxMarks) || 25));
    const practicalInstructions = body.practicalInstructions
      ? String(body.practicalInstructions).trim().slice(0, 2000)
      : null;
    const overrideExamDate = body.overrideExamDate ? String(body.overrideExamDate).slice(0, 10) : null;
    const overrideStartTime = body.overrideStartTime ? String(body.overrideStartTime).slice(0, 5) : null;
    const overrideDurationMinutes =
      body.overrideDurationMinutes && Number(body.overrideDurationMinutes) > 0
        ? Math.max(5, Math.min(480, Number(body.overrideDurationMinutes)))
        : null;

    if (!code || !name) {
      return NextResponse.json(
        { error: 'Subject code and name are required.' },
        { status: 400 }
      );
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const courseCheck = await sql`SELECT id, created_by FROM ncit_courses WHERE id = ${courseId}`;
    if (courseCheck.length === 0) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }
    if (user.role !== 'admin' && String(courseCheck[0].created_by) !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You can only add subjects to courses you created.' },
        { status: 403 }
      );
    }

    const dup = await sql`
      SELECT id FROM ncit_subjects WHERE course_id = ${courseId} AND UPPER(code) = ${code}
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: `Subject "${code}" already exists in this course.` },
        { status: 409 }
      );
    }

    const id = newId('sub');
    const now = new Date().toISOString();
    const inserted = await sql`
      INSERT INTO ncit_subjects (
        id, course_id, code, name, exam_mode, total_marks, passing_marks,
        override_exam_date, override_start_time, override_duration_minutes,
        practical_max_marks, practical_instructions, created_by, created_at, updated_at
      )
      VALUES (
        ${id}, ${courseId}, ${code}, ${name}, ${examMode}, ${totalMarks}, ${passingMarks},
        ${overrideExamDate}, ${overrideStartTime}, ${overrideDurationMinutes},
        ${practicalMaxMarks}, ${practicalInstructions}, ${user.id}, ${now}, ${now}
      )
      RETURNING *
    `;

    return NextResponse.json({ subject: { ...mapSubject(inserted[0]), canEdit: true } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to create subject.' }, { status: 500 });
  }
}
