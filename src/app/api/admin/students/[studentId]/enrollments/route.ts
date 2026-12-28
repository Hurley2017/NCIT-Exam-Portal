import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, newId } from '@/lib/ems-db';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden — Only Admin can modify student enrollments.' },
      { status: 403 }
    );
  }

  const { studentId } = await context.params;
  try {
    const body = await req.json();
    const courseIds: string[] = Array.isArray(body.courseIds)
      ? Array.from(new Set(body.courseIds.filter((x: unknown) => typeof x === 'string')))
      : [];

    await ensureEmsSchema();
    const sql = getEmsSql();

    const studentCheck = await sql`
      SELECT id FROM ncit_users WHERE id = ${studentId} AND role = 'student'
    `;
    if (studentCheck.length === 0) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }

    await sql`DELETE FROM ncit_enrollments WHERE student_id = ${studentId}`;
    const now = new Date().toISOString();
    for (const cid of courseIds) {
      const courseExists = await sql`SELECT id FROM ncit_courses WHERE id = ${cid}`;
      if (courseExists.length > 0) {
        await sql`
          INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
          VALUES (${newId('enr')}, ${studentId}, ${cid}, ${now})
          ON CONFLICT DO NOTHING
        `;
      }
    }

    return NextResponse.json({ ok: true, courseIds });
  } catch {
    return NextResponse.json({ error: 'Unable to update enrollments.' }, { status: 500 });
  }
}
