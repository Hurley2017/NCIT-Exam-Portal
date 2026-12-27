import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { updateStore } from '@/lib/store';
import { gradeAttemptOnSubmit } from '@/lib/grading';
import type { AnswerItem } from '@/lib/types';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  let incomingAnswers: AnswerItem[] | undefined;
  let autoSubmitted = false;

  try {
    const body = await req.json();
    if (Array.isArray(body.answers)) incomingAnswers = body.answers;
    if (body.autoSubmitted) autoSubmitted = true;
  } catch {
    // Allow empty POST body
  }

  const result = await updateStore((store) => {
    const idx = store.attempts.findIndex(
      (a) => a.id === id && a.studentId === user.id
    );
    if (idx === -1) return { status: 404, error: 'Attempt not found' } as const;

    const attempt = store.attempts[idx];
    if (attempt.status !== 'in_progress') {
      return { status: 200, attempt } as const;
    }

    const exam = store.exams.find((e) => e.id === attempt.examId);
    if (!exam) return { status: 404, error: 'Exam not found' } as const;

    const expired = Date.now() >= new Date(attempt.expiresAt).getTime();
    const graded = gradeAttemptOnSubmit(
      exam,
      attempt,
      incomingAnswers,
      autoSubmitted || expired
    );
    store.attempts[idx] = graded;
    return { status: 200, attempt: graded } as const;
  });

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ attempt: result.attempt });
}
