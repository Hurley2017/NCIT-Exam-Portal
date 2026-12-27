import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapTheoryAttempt } from '@/lib/ems-db';
import { finalizeTheoryAttempt } from '@/lib/theory-grader';
import type { TheoryAnswer } from '@/lib/ems-types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { attemptId } = await context.params;
  try {
    const body = await req.json();
    const incomingAnswers = Array.isArray(body.answers) ? (body.answers as TheoryAnswer[]) : undefined;
    const flaggedIds = Array.isArray(body.flaggedQuestionIds)
      ? body.flaggedQuestionIds.filter((x: unknown) => typeof x === 'string')
      : undefined;
    const tabDelta = Math.max(0, Math.min(5, Math.floor(Number(body.tabSwitchDelta) || 0)));

    await ensureEmsSchema();
    const sql = getEmsSql();

    const rows = await sql`
      SELECT * FROM ncit_theory_attempts WHERE id = ${attemptId} AND student_id = ${user.id}
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });
    }
    const curr = mapTheoryAttempt(rows[0]);
    if (curr.status !== 'in_progress') {
      return NextResponse.json({ error: 'Already submitted', alreadySubmitted: true }, { status: 409 });
    }

    if (Date.now() >= new Date(curr.expiresAt).getTime()) {
      const finalized = await finalizeTheoryAttempt(attemptId, incomingAnswers, true);
      return NextResponse.json(
        { error: 'Time expired — exam auto-submitted.', alreadySubmitted: true, autoSubmitted: true, attempt: finalized },
        { status: 409 }
      );
    }

    const validSet = new Set(curr.questionOrder);
    const ansMap = new Map(curr.answers.map((a) => [a.questionId, a.selectedOptionId]));
    if (incomingAnswers) {
      for (const a of incomingAnswers) {
        if (a && validSet.has(a.questionId)) {
          ansMap.set(a.questionId, a.selectedOptionId);
        }
      }
    }
    const mergedAnswers = Array.from(ansMap.entries()).map(([questionId, selectedOptionId]) => ({
      questionId,
      selectedOptionId,
    }));
    const mergedFlags = flaggedIds
      ? Array.from(new Set(flaggedIds.filter((id: string) => validSet.has(id))))
      : curr.flaggedQuestionIds;

    await sql`
      UPDATE ncit_theory_attempts
      SET
        answers = ${JSON.stringify(mergedAnswers)}::jsonb,
        flagged_question_ids = ${JSON.stringify(mergedFlags)}::jsonb,
        tab_switch_count = tab_switch_count + ${tabDelta}
      WHERE id = ${attemptId}
    `;

    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch {
    return NextResponse.json({ error: 'Unable to autosave.' }, { status: 500 });
  }
}
