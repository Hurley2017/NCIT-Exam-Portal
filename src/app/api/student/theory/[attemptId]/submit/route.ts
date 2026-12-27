import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';
import { finalizeTheoryAttempt } from '@/lib/theory-grader';
import type { TheoryAnswer } from '@/lib/ems-types';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { attemptId } = await context.params;
  let incomingAnswers: TheoryAnswer[] | undefined;
  let autoSubmitted = false;
  try {
    const body = await req.json();
    if (Array.isArray(body.answers)) incomingAnswers = body.answers;
    if (body.autoSubmitted) autoSubmitted = true;
  } catch {
    // allow empty body
  }

  await ensureEmsSchema();
  const sql = getEmsSql();
  const owns = await sql`
    SELECT id FROM ncit_theory_attempts WHERE id = ${attemptId} AND student_id = ${user.id}
  `;
  if (owns.length === 0) {
    return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });
  }

  const attempt = await finalizeTheoryAttempt(attemptId, incomingAnswers, autoSubmitted);
  return NextResponse.json({ attempt });
}
