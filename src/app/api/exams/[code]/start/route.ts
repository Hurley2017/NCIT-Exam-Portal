import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { updateStore } from '@/lib/store';
import { gradeAttemptOnSubmit } from '@/lib/grading';
import {
  computeExamTotals,
  generateId,
  sanitizeQuestionsForStudent,
  shuffleArray,
} from '@/lib/utils';
import type { Attempt } from '@/lib/types';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Please log in to start the exam.' }, { status: 401 });
  }
  if (user.role !== 'student') {
    return NextResponse.json(
      { error: 'Only student accounts can take exams.' },
      { status: 403 }
    );
  }

  const { code } = await context.params;
  const normalizedCode = code.trim().toUpperCase();

  const result = await updateStore((store) => {
    const exam = store.exams.find(
      (e) => e.code.toUpperCase() === normalizedCode && e.isPublished
    );
    if (!exam) {
      return { status: 404, error: 'Exam not found or not published.' } as const;
    }

    const existingIdx = store.attempts.findIndex(
      (a) => a.examId === exam.id && a.studentId === user.id
    );

    if (existingIdx !== -1) {
      const existing = store.attempts[existingIdx];
      if (existing.status === 'in_progress') {
        if (Date.now() >= new Date(existing.expiresAt).getTime()) {
          const autoSubmitted = gradeAttemptOnSubmit(exam, existing, undefined, true);
          store.attempts[existingIdx] = autoSubmitted;
          return { status: 200, exam, attempt: autoSubmitted, expired: true } as const;
        }
        return { status: 200, exam, attempt: existing, expired: false } as const;
      }
      return { status: 200, exam, attempt: existing, alreadySubmitted: true } as const;
    }

    const now = Date.now();
    const expiresAt = new Date(now + exam.durationMinutes * 60 * 1000).toISOString();
    const questionOrder = exam.shuffleQuestions
      ? shuffleArray(exam.questions.map((q) => q.id))
      : exam.questions.map((q) => q.id);

    const optionOrderMap: Record<string, string[]> = {};
    for (const q of exam.questions) {
      if (q.type === 'MCQ' && q.options) {
        optionOrderMap[q.id] = exam.shuffleOptions
          ? shuffleArray(q.options.map((o) => o.id))
          : q.options.map((o) => o.id);
      }
    }

    const { mcqTotal, saqTotal, totalMarks } = computeExamTotals(exam.questions);

    const attempt: Attempt = {
      id: generateId('att'),
      examId: exam.id,
      studentId: user.id,
      studentName: user.name,
      studentRoll: user.studentId,
      questionOrder,
      optionOrderMap,
      answers: [],
      startedAt: new Date(now).toISOString(),
      expiresAt,
      tabSwitchCount: 0,
      status: 'in_progress',
      mcqScore: 0,
      mcqTotal,
      saqScore: 0,
      saqTotal,
      totalScore: 0,
      totalMarks,
    };

    store.attempts.push(attempt);
    return { status: 201, exam, attempt, expired: false } as const;
  });

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    {
      attempt: result.attempt,
      exam: {
        id: result.exam.id,
        code: result.exam.code,
        title: result.exam.title,
        subject: result.exam.subject,
        durationMinutes: result.exam.durationMinutes,
        maxTabSwitches: result.exam.maxTabSwitches,
        autoSubmitOnTabLimit: Boolean(result.exam.autoSubmitOnTabLimit),
        passingMarks: result.exam.passingMarks,
      },
      questions: sanitizeQuestionsForStudent(result.exam, result.attempt),
      alreadySubmitted: 'alreadySubmitted' in result ? result.alreadySubmitted : false,
      expired: 'expired' in result ? result.expired : false,
    },
    { status: result.status }
  );
}
