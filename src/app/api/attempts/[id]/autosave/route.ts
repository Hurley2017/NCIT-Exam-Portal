import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { updateStore } from '@/lib/store';
import { gradeAttemptOnSubmit } from '@/lib/grading';
import type { AnswerItem } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = await req.json();
    const incomingAnswers = Array.isArray(body.answers)
      ? (body.answers as AnswerItem[])
      : undefined;
    const incomingFlags = Array.isArray(body.flaggedQuestionIds)
      ? (body.flaggedQuestionIds.filter((f: unknown) => typeof f === 'string') as string[])
      : undefined;
    const rawDelta = Number(body.tabSwitchDelta) || 0;
    const tabSwitchDelta = Math.max(0, Math.min(5, Math.floor(rawDelta)));

    const result = await updateStore((store) => {
      const idx = store.attempts.findIndex(
        (a) => a.id === id && a.studentId === user.id
      );
      if (idx === -1) return { status: 404, error: 'Attempt not found' } as const;

      const attempt = store.attempts[idx];
      if (attempt.status !== 'in_progress') {
        return {
          status: 409,
          error: 'This exam has already been submitted.',
          alreadySubmitted: true,
        } as const;
      }

      const exam = store.exams.find((e) => e.id === attempt.examId);
      if (!exam) return { status: 404, error: 'Exam not found' } as const;

      // Server-side deadline enforcement
      if (Date.now() >= new Date(attempt.expiresAt).getTime()) {
        const graded = gradeAttemptOnSubmit(
          exam,
          attempt,
          incomingAnswers,
          true,
          'timeout'
        );
        store.attempts[idx] = graded;
        return {
          status: 409,
          error: 'Time expired — exam has been auto-submitted.',
          alreadySubmitted: true,
          autoSubmitted: true,
        } as const;
      }

      const validQMap = new Map(exam.questions.map((q) => [q.id, q]));
      const answerMap = new Map<string, AnswerItem>();
      for (const a of attempt.answers) {
        if (validQMap.has(a.questionId)) answerMap.set(a.questionId, { ...a });
      }
      if (incomingAnswers) {
        for (const a of incomingAnswers) {
          if (!a || typeof a.questionId !== 'string') continue;
          const q = validQMap.get(a.questionId);
          if (!q) continue;
          if (q.type === 'MCQ') {
            const validOpt =
              typeof a.selectedOptionId === 'string' &&
              Boolean(q.options?.some((o) => o.id === a.selectedOptionId));
            answerMap.set(q.id, {
              ...answerMap.get(q.id),
              questionId: q.id,
              selectedOptionId: validOpt ? a.selectedOptionId : undefined,
            });
          } else {
            answerMap.set(q.id, {
              ...answerMap.get(q.id),
              questionId: q.id,
              textAnswer:
                typeof a.textAnswer === 'string' ? a.textAnswer.slice(0, 10000) : '',
            });
          }
        }
      }

      attempt.answers = Array.from(answerMap.values());
      if (incomingFlags) {
        attempt.flaggedQuestionIds = Array.from(
          new Set(incomingFlags.filter((fid) => validQMap.has(fid)))
        );
      }
      if (tabSwitchDelta > 0) {
        attempt.tabSwitchCount += tabSwitchDelta;
      }

      // Optional teacher setting: auto-submit when exceeding max tab switches
      if (
        exam.autoSubmitOnTabLimit &&
        attempt.tabSwitchCount >= exam.maxTabSwitches
      ) {
        const graded = gradeAttemptOnSubmit(
          exam,
          attempt,
          undefined,
          true,
          'tab_limit'
        );
        store.attempts[idx] = graded;
        return {
          status: 409,
          error: 'Maximum tab-switch limit reached — exam auto-submitted.',
          alreadySubmitted: true,
          autoSubmitted: true,
          reason: 'tab_limit',
        } as const;
      }

      store.attempts[idx] = attempt;
      return {
        status: 200,
        tabSwitchCount: attempt.tabSwitchCount,
      } as const;
    });

    if ('error' in result) {
      return NextResponse.json(
        {
          error: result.error,
          alreadySubmitted: 'alreadySubmitted' in result ? result.alreadySubmitted : false,
          autoSubmitted: 'autoSubmitted' in result ? result.autoSubmitted : false,
        },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      savedAt: new Date().toISOString(),
      tabSwitchCount: result.tabSwitchCount,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to save progress' }, { status: 500 });
  }
}
