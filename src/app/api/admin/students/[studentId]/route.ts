import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapSafeUser } from '@/lib/ems-db';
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
      SELECT id, login_id, student_id, name, department, mobile, address, franchise_name
      FROM ncit_users
      WHERE id = ${studentId} AND role = 'student'
    `;
    if (existing.length === 0) {
      return NextResponse.json({ error: 'Student record not found.' }, { status: 404 });
    }

    const body = await req.json();
    const enrollmentNumber =
      body.enrollmentNumber !== undefined
        ? String(body.enrollmentNumber).trim().toUpperCase()
        : String(existing[0].student_id || existing[0].login_id).toUpperCase();
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 100) : String(existing[0].name);
    const mobile =
      body.mobile !== undefined
        ? String(body.mobile || '').trim().replace(/\s+/g, '').slice(0, 20)
        : String(existing[0].mobile || '');
    const department =
      body.department !== undefined
        ? String(body.department || '').trim().slice(0, 80) || null
        : existing[0].department
        ? String(existing[0].department)
        : null;
    const address =
      body.address !== undefined
        ? String(body.address || '').trim().slice(0, 240) || null
        : existing[0].address
        ? String(existing[0].address)
        : null;
    const franchiseName =
      body.franchiseName !== undefined
        ? String(body.franchiseName || '').trim().slice(0, 100) || null
        : existing[0].franchise_name
        ? String(existing[0].franchise_name)
        : null;
    const newPassword = body.newPassword !== undefined ? String(body.newPassword) : '';

    if (!isValidStudentId(enrollmentNumber)) {
      return NextResponse.json(
        { error: 'Enrollment Number must follow format NCITXXXXXX (e.g. NCIT100003).' },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: 'Student full name is required.' }, { status: 400 });
    }
    if (mobile && (mobile.length < 6 || mobile.length > 20)) {
      return NextResponse.json({ error: 'Mobile number must be 6–20 characters.' }, { status: 400 });
    }
    if (newPassword && newPassword.length < 6) {
      return NextResponse.json(
        { error: 'New temporary password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const dup = await sql`
      SELECT id FROM ncit_users
      WHERE id <> ${studentId}
        AND (UPPER(login_id) = ${enrollmentNumber} OR UPPER(student_id) = ${enrollmentNumber})
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: `Another student already uses Enrollment Number ${enrollmentNumber}.` },
        { status: 409 }
      );
    }

    const updated = newPassword
      ? await sql`
          UPDATE ncit_users
          SET login_id = ${enrollmentNumber},
              student_id = ${enrollmentNumber},
              name = ${name},
              mobile = ${mobile || null},
              department = ${department},
              address = ${address},
              franchise_name = ${franchiseName},
              password_hash = ${hashPassword(newPassword)},
              must_change_password = TRUE
          WHERE id = ${studentId} AND role = 'student'
          RETURNING id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
        `
      : await sql`
          UPDATE ncit_users
          SET login_id = ${enrollmentNumber},
              student_id = ${enrollmentNumber},
              name = ${name},
              mobile = ${mobile || null},
              department = ${department},
              address = ${address},
              franchise_name = ${franchiseName}
          WHERE id = ${studentId} AND role = 'student'
          RETURNING id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
        `;

    const enrollments = await sql`
      SELECT course_id FROM ncit_enrollments WHERE student_id = ${studentId}
    `;

    return NextResponse.json({
      student: {
        ...mapSafeUser(updated[0]),
        courseIds: enrollments.map((e) => String(e.course_id)),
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
      { error: 'Forbidden — Only Admin can edit student records. Teachers have view-only access.' },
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

  // Cascade cleanup of dependent records (in case FKs aren't ON DELETE CASCADE)
  await sql`DELETE FROM ncit_enrollments WHERE student_id = ${studentId}`;
  await sql`DELETE FROM ncit_theory_attempts WHERE student_id = ${studentId}`;
  await sql`DELETE FROM ncit_practical_submissions WHERE student_id = ${studentId}`;
  await sql`DELETE FROM ncit_users WHERE id = ${studentId} AND role = 'student'`;

  return NextResponse.json({ ok: true });
}
