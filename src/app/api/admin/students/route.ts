import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, newId } from '@/lib/ems-db';
import { isValidStudentId } from '@/lib/security';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  await ensureEmsSchema();
  const sql = getEmsSql();

  const [students, enrollments, courses] = await Promise.all([
    sql`
      SELECT id, login_id, student_id, name, created_at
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
      id: String(s.id),
      loginId: String(s.login_id),
      studentId: s.student_id ? String(s.student_id) : String(s.login_id),
      registrationNumber: s.student_id ? String(s.student_id) : String(s.login_id),
      name: String(s.name),
      courseIds: enrollMap.get(String(s.id)) ?? [],
      createdAt: String(s.created_at),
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
    const registrationNumber = String(
      body.registrationNumber || body.enrollmentNumber || body.studentId || ''
    )
      .trim()
      .toUpperCase();
    const name = String(body.name || '').trim().slice(0, 100);
    const courseIds: string[] = Array.isArray(body.courseIds)
      ? Array.from(new Set(body.courseIds.filter((c: unknown) => typeof c === 'string')))
      : [];

    if (!isValidStudentId(registrationNumber)) {
      return NextResponse.json(
        { error: 'Please enter a valid Registration Number (e.g. NCIT100003).' },
        { status: 400 }
      );
    }
    if (!name) {
      return NextResponse.json({ error: 'Student full name is required.' }, { status: 400 });
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const dup = await sql`
      SELECT id FROM ncit_users
      WHERE UPPER(login_id) = ${registrationNumber} OR UPPER(student_id) = ${registrationNumber}
    `;
    if (dup.length > 0) {
      return NextResponse.json(
        { error: `Student with Registration Number ${registrationNumber} already exists.` },
        { status: 409 }
      );
    }

    const id = newId('usr');
    const now = new Date().toISOString();
    // Students enter using Registration Number only; store an unguessable random hash internally.
    const randomHash = hashPassword(crypto.randomBytes(32).toString('hex'));

    const inserted = await sql`
      INSERT INTO ncit_users (
        id, login_id, email, name, role, student_id, department,
        mobile, address, franchise_name, must_change_password, password_hash, created_at
      )
      VALUES (
        ${id}, ${registrationNumber}, NULL, ${name}, 'student', ${registrationNumber}, NULL,
        NULL, NULL, NULL, FALSE, ${randomHash}, ${now}
      )
      RETURNING id, login_id, student_id, name, created_at
    `;

    const validCourseIds: string[] = [];
    for (const cid of courseIds) {
      const courseCheck = await sql`SELECT id FROM ncit_courses WHERE id = ${cid}`;
      if (courseCheck.length > 0) {
        await sql`
          INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
          VALUES (${newId('enr')}, ${id}, ${cid}, ${now})
          ON CONFLICT DO NOTHING
        `;
        validCourseIds.push(cid);
      }
    }

    return NextResponse.json(
      {
        student: {
          id: String(inserted[0].id),
          loginId: String(inserted[0].login_id),
          studentId: String(inserted[0].student_id),
          registrationNumber: String(inserted[0].student_id),
          name: String(inserted[0].name),
          courseIds: validCourseIds,
          createdAt: String(inserted[0].created_at),
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to create student.' }, { status: 500 });
  }
}
