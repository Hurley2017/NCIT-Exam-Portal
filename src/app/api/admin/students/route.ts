import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapSafeUser, newId } from '@/lib/ems-db';
import { isValidStudentId } from '@/lib/security';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await ensureEmsSchema();
  const sql = getEmsSql();

  const [students, enrollments, courses] = await Promise.all([
    sql`
      SELECT id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
      FROM ncit_users
      WHERE role = 'student'
      ORDER BY created_at DESC
    `,
    sql`SELECT student_id, course_id FROM ncit_enrollments`,
    sql`SELECT id, code, name FROM ncit_courses ORDER BY code ASC`,
  ]);

  const enrollMap = new Map<string, string[]>();
  for (const e of enrollments) {
    const sid = String(e.student_id);
    const list = enrollMap.get(sid) ?? [];
    list.push(String(e.course_id));
    enrollMap.set(sid, list);
  }

  return NextResponse.json({
    students: students.map((s) => ({
      ...mapSafeUser(s),
      courseIds: enrollMap.get(String(s.id)) ?? [],
    })),
    courses: courses.map((c) => ({
      id: String(c.id),
      code: String(c.code),
      name: String(c.name),
    })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden — Only Admin can create student records. Teachers have view-only access.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const enrollmentNumber = String(body.enrollmentNumber || body.studentId || '').trim().toUpperCase();
    const mobile = String(body.mobile || '').trim().replace(/\s+/g, '');
    const name = String(body.name || '').trim().slice(0, 100);
    const department = body.department ? String(body.department).trim().slice(0, 80) : null;
    const address = body.address ? String(body.address).trim().slice(0, 240) : null;
    const franchiseName = body.franchiseName ? String(body.franchiseName).trim().slice(0, 100) : null;
    const courseIds = Array.isArray(body.courseIds)
      ? body.courseIds.filter((c: unknown) => typeof c === 'string')
      : [];

    if (!isValidStudentId(enrollmentNumber)) {
      return NextResponse.json(
        { error: 'Enrollment Number must follow format NCITXXXXXX (e.g. NCIT100003).' },
        { status: 400 }
      );
    }
    if (!mobile || mobile.length < 6 || mobile.length > 20) {
      return NextResponse.json(
        { error: 'Valid Mobile Number is required (used as the default password).' },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: 'Student full name is required.' }, { status: 400 });
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const dup = await sql`
      SELECT id FROM ncit_users WHERE UPPER(login_id) = ${enrollmentNumber} OR UPPER(student_id) = ${enrollmentNumber}
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: `Student with Enrollment Number ${enrollmentNumber} already exists.` },
        { status: 409 }
      );
    }

    const id = newId('usr');
    const now = new Date().toISOString();
    const passwordHash = hashPassword(mobile);

    const inserted = await sql`
      INSERT INTO ncit_users (
        id, login_id, email, name, role, student_id, department,
        mobile, address, franchise_name, must_change_password, password_hash, created_at
      )
      VALUES (
        ${id}, ${enrollmentNumber}, NULL, ${name}, 'student', ${enrollmentNumber}, ${department},
        ${mobile}, ${address}, ${franchiseName}, TRUE, ${passwordHash}, ${now}
      )
      RETURNING id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, created_at
    `;

    for (const cid of courseIds) {
      await sql`
        INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
        VALUES (${newId('enr')}, ${id}, ${cid}, ${now})
        ON CONFLICT DO NOTHING
      `;
    }

    return NextResponse.json(
      { student: { ...mapSafeUser(inserted[0]), courseIds } },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to create student.' }, { status: 500 });
  }
}
