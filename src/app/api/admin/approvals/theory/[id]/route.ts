import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapTheoryAttempt } from '@/lib/ems-db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  try {
    const body = await req.json();
    await ensureEmsSchema();
    const sql = getEmsSql();

    const rows = await sql`
      SELECT t.*, c.created_by AS course_created_by, s.created_by AS subject_created_by
      FROM ncit_theory_attempts t
      INNER JOIN ncit_courses c ON c.id = t.course_id
      INNER JOIN ncit_subjects s ON s.id = t.subject_id
      WHERE t.id = ${id}
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Theory attempt not found' }, { status: 404 });
    }
    if (
      user.role !== 'admin' &&
      String(rows[0].course_created_by || '') !== user.id &&
      String(rows[0].subject_created_by || '') !== user.id
    ) {
      return NextResponse.json(
        { error: 'Forbidden — You can only grade attempts in your own courses/subjects.' },
        { status: 403 }
      );
    }
    const curr = mapTheoryAttempt(rows[0]);
    if (curr.status === 'in_progress') {
      return NextResponse.json({ error: 'Cannot approve an exam still in progress.' }, { status: 400 });
    }

    const rawMarks =
      body.approvedMarks !== undefined ? Number(body.approvedMarks) : curr.obtainedMarks;
    const safeMarks = Number.isFinite(rawMarks)
      ? Math.max(0, Math.min(curr.totalMarks || 500, Math.round(rawMarks * 100) / 100))
      : curr.obtainedMarks;
    const remarks =
      body.adminRemarks !== undefined
        ? String(body.adminRemarks).trim().slice(0, 1000) || null
        : curr.adminRemarks ?? null;
    const now = new Date().toISOString();

    const updated = await sql`
      UPDATE ncit_theory_attempts
      SET
        status = 'approved',
        approved_marks = ${safeMarks},
        admin_remarks = ${remarks},
        approved_by = ${user.id},
        approved_at = ${now}
      WHERE id = ${id}
      RETURNING *
    `;

    return NextResponse.json({ attempt: mapTheoryAttempt(updated[0]) });
  } catch {
    return NextResponse.json({ error: 'Unable to approve theory exam.' }, { status: 500 });
  }
}
