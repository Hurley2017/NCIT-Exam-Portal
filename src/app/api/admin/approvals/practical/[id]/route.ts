import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapPracticalSubmission } from '@/lib/ems-db';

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

    const rows = await sql`SELECT * FROM ncit_practical_submissions WHERE id = ${id}`;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Practical submission not found' }, { status: 404 });
    }
    const curr = mapPracticalSubmission(rows[0]);

    const rawMarks = Number(body.obtainedMarks);
    if (!Number.isFinite(rawMarks)) {
      return NextResponse.json({ error: 'Please enter valid numeric marks.' }, { status: 400 });
    }
    const safeMarks = Math.max(
      0,
      Math.min(curr.maxMarks > 0 ? curr.maxMarks : 200, Math.round(rawMarks * 100) / 100)
    );
    const remarks =
      body.adminRemarks !== undefined
        ? String(body.adminRemarks).trim().slice(0, 1000) || null
        : curr.adminRemarks ?? null;
    const now = new Date().toISOString();

    const updated = await sql`
      UPDATE ncit_practical_submissions
      SET
        status = 'approved',
        obtained_marks = ${safeMarks},
        admin_remarks = ${remarks},
        approved_by = ${user.id},
        approved_at = ${now}
      WHERE id = ${id}
      RETURNING *
    `;

    return NextResponse.json({ submission: mapPracticalSubmission(updated[0]) });
  } catch {
    return NextResponse.json({ error: 'Unable to approve practical submission.' }, { status: 500 });
  }
}
