import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, newId } from '@/lib/ems-db';
import { isValidStudentId } from '@/lib/security';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden — Only Admin can edit student records. Teachers have view-only access.' },
      { status: 403 }
    );
  }

  const { studentId } = await context.params;
  try {
    await ensureEmsSchema();
    const sql = getEmsSql();

    const existing = await sql`
      SELECT id, login_id, student_id, name
      FROM ncit_users
      WHERE id = ${studentId} AND role = 'student'
    `;
    if (existing.length === 0) {
      return NextResponse.json({ error: 'Student record not found.' }, { status: 404 });
    }

    const body = await req.json();
    const regInput =
      body.registrationNumber !== undefined
        ? body.registrationNumber
        : body.enrollmentNumber !== undefined
        ? body.enrollmentNumber
        : body.studentId;
    const registrationNumber =
      regInput !== undefined
        ? String(regInput).trim().toUpperCase()
        : String(existing[0].student_id || existing[0].login_id).toUpperCase();
    const name =
      body.name !== undefined
        ? String(body.name).trim().slice(0, 100)
        : String(existing[0].name);

    if (!isValidStudentId(registrationNumber)) {
      return NextResponse.json(
        { error: 'Please enter a valid Registration Number (e.g. NCIT100003).' },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: 'Student full name is required.' }, { status: 400 });
    }

    const dup = await sql`
      SELECT id FROM ncit_users
      WHERE id <> ${studentId}
        AND (UPPER(login_id) = ${registrationNumber} OR UPPER(student_id) = ${registrationNumber})
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: `Another student already uses Registration Number ${registrationNumber}.` },
        { status: 409 }
      );
    }

    const updated = await sql`
      UPDATE ncit_users
      SET login_id = ${registrationNumber},
          student_id = ${registrationNumber},
          name = ${name},
          must_change_password = FALSE
      WHERE id = ${studentId} AND role = 'student'
      RETURNING id, login_id, student_id, name, created_at
    `;

    let finalCourseIds: string[];
    if (Array.isArray(body.courseIds)) {
      const requested: string[] = Array.from(
        new Set(body.courseIds.filter((c: unknown) => typeof c === 'string'))
      );
      await sql`DELETE FROM ncit_enrollments WHERE student_id = ${studentId}`;
      const now = new Date().toISOString();
      finalCourseIds = [];
      for (const cid of requested) {
        const courseExists = await sql`SELECT id FROM ncit_courses WHERE id = ${cid}`;
        if (courseExists.length > 0) {
          await sql`
            INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
            VALUES (${newId('enr')}, ${studentId}, ${cid}, ${now})
            ON CONFLICT DO NOTHING
          `;
          finalCourseIds.push(cid);
        }
      }
    } else {
      const enrollments = await sql`
        SELECT course_id FROM ncit_enrollments WHERE student_id = ${studentId}
      `;
      finalCourseIds = enrollments.map((e) => String(e.course_id));
    }

    return NextResponse.json({
      student: {
        id: String(updated[0].id),
        loginId: String(updated[0].login_id),
        studentId: String(updated[0].student_id),
        registrationNumber: String(updated[0].student_id),
        name: String(updated[0].name),
        courseIds: finalCourseIds,
        createdAt: String(updated[0].created_at),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Unable to update student record.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden — Only Admin can delete student records. Teachers have view-only access.' },
      { status: 403 }
    );
  }

  const { studentId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const existing = await sql`
    SELECT id FROM ncit_users WHERE id = ${studentId} AND role = 'student'
  `;
  if (existing.length === 0) {
    return NextResponse.json({ error: 'Student record not found.' }, { status: 404 });
  }

  await sql`DELETE FROM ncit_enrollments WHERE student_id = ${studentId}`;
  await sql`DELETE FROM ncit_theory_attempts WHERE student_id = ${studentId}`;
  await sql`DELETE FROM ncit_practical_submissions WHERE student_id = ${studentId}`;
  await sql`DELETE FROM ncit_users WHERE id = ${studentId} AND role = 'student'`;

  return NextResponse.json({ ok: true });
}
