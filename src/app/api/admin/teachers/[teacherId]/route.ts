import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapSafeUser } from '@/lib/ems-db';
import { isValidTeacherLoginId } from '@/lib/security';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden — Admin (Owner) access required.' }, { status: 403 });
  }

  const { teacherId } = await context.params;
  try {
    await ensureEmsSchema();
    const sql = getEmsSql();

    const existing = await sql`
      SELECT id, login_id, email, name, department, mobile, franchise_name
      FROM ncit_users
      WHERE id = ${teacherId} AND role = 'teacher'
    `;
    if (existing.length === 0) {
      return NextResponse.json({ error: 'Teacher record not found.' }, { status: 404 });
    }

    const body = await req.json();
    const loginId = body.loginId !== undefined ? String(body.loginId).trim() : String(existing[0].login_id);
    const emailRaw = body.email !== undefined ? String(body.email || '').trim().toLowerCase() : (existing[0].email ? String(existing[0].email) : '');
    const email = emailRaw ? emailRaw : null;
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 100) : String(existing[0].name);
    const department = body.department !== undefined ? (String(body.department || '').trim().slice(0, 80) || null) : (existing[0].department ? String(existing[0].department) : null);
    const mobile = body.mobile !== undefined ? (String(body.mobile || '').trim().replace(/\s+/g, '').slice(0, 20) || null) : (existing[0].mobile ? String(existing[0].mobile) : null);
    const franchiseName = body.franchiseName !== undefined ? (String(body.franchiseName || '').trim().slice(0, 100) || null) : (existing[0].franchise_name ? String(existing[0].franchise_name) : null);
    const newPassword = body.newPassword !== undefined ? String(body.newPassword) : '';

    if (!isValidTeacherLoginId(loginId)) {
      return NextResponse.json(
        { error: 'Teacher Login ID must be 3–64 characters (letters, numbers, dot, underscore, hyphen, or email).' },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: 'Teacher full name is required.' }, { status: 400 });
    }
    if (newPassword && newPassword.length < 6) {
      return NextResponse.json(
        { error: 'New temporary password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const dup = await sql`
      SELECT id FROM ncit_users
      WHERE id <> ${teacherId}
        AND (
          LOWER(login_id) = ${loginId.toLowerCase()}
          OR (${email !== null} AND LOWER(email) = ${email ?? ''})
        )
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: 'Another user already uses that Login ID or email.' },
        { status: 409 }
      );
    }

    const updated = newPassword
      ? await sql`
          UPDATE ncit_users
          SET login_id = ${loginId},
              email = ${email},
              name = ${name},
              department = ${department},
              mobile = ${mobile},
              franchise_name = ${franchiseName},
              password_hash = ${hashPassword(newPassword)},
              must_change_password = TRUE
          WHERE id = ${teacherId} AND role = 'teacher'
          RETURNING id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
        `
      : await sql`
          UPDATE ncit_users
          SET login_id = ${loginId},
              email = ${email},
              name = ${name},
              department = ${department},
              mobile = ${mobile},
              franchise_name = ${franchiseName}
          WHERE id = ${teacherId} AND role = 'teacher'
          RETURNING id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
        `;

    return NextResponse.json({ teacher: mapSafeUser(updated[0]) });
  } catch {
    return NextResponse.json({ error: 'Unable to update teacher record.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden — Admin (Owner) access required.' }, { status: 403 });
  }

  const { teacherId } = await context.params;
  if (teacherId === user.id) {
    return NextResponse.json({ error: 'You cannot delete your own account.' }, { status: 400 });
  }

  await ensureEmsSchema();
  const sql = getEmsSql();

  const existing = await sql`
    SELECT id FROM ncit_users WHERE id = ${teacherId} AND role = 'teacher'
  `;
  if (existing.length === 0) {
    return NextResponse.json({ error: 'Teacher record not found.' }, { status: 404 });
  }

  await sql`DELETE FROM ncit_users WHERE id = ${teacherId} AND role = 'teacher'`;
  return NextResponse.json({ ok: true });
}
