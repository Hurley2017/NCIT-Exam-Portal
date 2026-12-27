import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapSafeUser, newId } from '@/lib/ems-db';
import { isValidTeacherLoginId } from '@/lib/security';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden — Admin (Owner) access required.' }, { status: 403 });
  }

  await ensureEmsSchema();
  const sql = getEmsSql();

  const teachers = await sql`
    SELECT id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
    FROM ncit_users
    WHERE role = 'teacher'
    ORDER BY created_at DESC
  `;

  return NextResponse.json({
    teachers: teachers.map((t) => mapSafeUser(t)),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden — Admin (Owner) access required.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const loginId = String(body.loginId || '').trim();
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const name = String(body.name || '').trim().slice(0, 100);
    const password = String(body.password || '');
    const department = body.department ? String(body.department).trim().slice(0, 80) : null;
    const mobile = body.mobile ? String(body.mobile).trim().replace(/\s+/g, '').slice(0, 20) : null;
    const franchiseName = body.franchiseName ? String(body.franchiseName).trim().slice(0, 100) : null;

    if (!isValidTeacherLoginId(loginId)) {
      return NextResponse.json(
        { error: 'Teacher Login ID must be 3–64 characters (letters, numbers, dot, underscore, hyphen, or email).' },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: 'Teacher full name is required.' }, { status: 400 });
    }
    if (!password || password.length < 6) {
      return NextResponse.json(
        { error: 'Temporary password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const dup = await sql`
      SELECT id FROM ncit_users
      WHERE LOWER(login_id) = ${loginId.toLowerCase()}
         OR (${email !== null} AND LOWER(email) = ${email ?? ''})
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: 'A user with that Login ID or email already exists.' },
        { status: 409 }
      );
    }

    const id = newId('usr');
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    const inserted = await sql`
      INSERT INTO ncit_users (
        id, login_id, email, name, role, student_id, department,
        mobile, address, franchise_name, must_change_password, password_hash, created_at
      )
      VALUES (
        ${id}, ${loginId}, ${email}, ${name}, 'teacher', NULL, ${department},
        ${mobile}, NULL, ${franchiseName}, TRUE, ${passwordHash}, ${now}
      )
      RETURNING id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
    `;

    return NextResponse.json({ teacher: mapSafeUser(inserted[0]) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to create teacher account.' }, { status: 500 });
  }
}
