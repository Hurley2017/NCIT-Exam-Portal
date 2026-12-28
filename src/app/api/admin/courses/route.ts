import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapCourse, newId } from '@/lib/ems-db';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await ensureEmsSchema();
  const sql = getEmsSql();
  const rows = await sql`
    SELECT
      c.*,
      u.name AS created_by_name,
      u.login_id AS created_by_login_id,
      (SELECT COUNT(*)::int FROM ncit_subjects s WHERE s.course_id = c.id) AS subject_count,
      (SELECT COUNT(*)::int FROM ncit_enrollments e WHERE e.course_id = c.id) AS enrollment_count
    FROM ncit_courses c
    LEFT JOIN ncit_users u ON u.id = c.created_by
    ORDER BY c.created_at DESC
  `;

  return NextResponse.json({
    courses: rows.map((r) => {
      const course = mapCourse(r);
      return {
        ...course,
        canEdit: user.role === 'admin' || course.createdBy === user.id,
      };
    }),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  try {
    const body = await req.json();
    const code = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    const name = String(body.name || '').trim().slice(0, 140);
    const description = body.description ? String(body.description).trim().slice(0, 1000) : null;
    const examDate = body.examDate ? String(body.examDate).slice(0, 10) : null;
    const startTime = body.startTime ? String(body.startTime).slice(0, 5) : null;
    const durationMinutes = Math.max(5, Math.min(480, Number(body.durationMinutes) || 60));
    const enforceSchedule = body.enforceSchedule !== undefined ? Boolean(body.enforceSchedule) : true;
    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

    if (!code || !name) {
      return NextResponse.json(
        { error: 'Course code and course name are required.' },
        { status: 400 }
      );
    }

    await ensureEmsSchema();
    const sql = getEmsSql();
    const existing = await sql`SELECT id FROM ncit_courses WHERE UPPER(code) = ${code}`;
    if (existing.length > 0) {
      return NextResponse.json(
        { error: `A course with code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const id = newId('crs');
    const now = new Date().toISOString();
    const inserted = await sql`
      INSERT INTO ncit_courses (
        id, code, name, description, exam_date, start_time,
        duration_minutes, enforce_schedule, is_active, created_by, created_at, updated_at
      )
      VALUES (
        ${id}, ${code}, ${name}, ${description}, ${examDate}, ${startTime},
        ${durationMinutes}, ${enforceSchedule}, ${isActive}, ${user.id}, ${now}, ${now}
      )
      RETURNING *
    `;

    return NextResponse.json({ course: mapCourse(inserted[0]) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to create course.' }, { status: 500 });
  }
}
