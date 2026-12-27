import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/store';
import { getSessionUser } from '@/lib/auth';
import { checkRateLimit, getClientIp, isValidExamCode } from '@/lib/security';
import { computeExamTotals } from '@/lib/utils';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const ip = getClientIp(req.headers);
  const limit = checkRateLimit(`examLookup:${ip}`, 40, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please retry in ${limit.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  const { code } = await context.params;
  const normalizedCode = code.trim().toUpperCase();
  if (!isValidExamCode(normalizedCode)) {
    return NextResponse.json(
      { error: 'Please enter a valid exam code format.' },
      { status: 400 }
    );
  }

  const store = await getStore();
  const exam = store.exams.find((e) => e.code.toUpperCase() === normalizedCode);

  if (!exam || !exam.isPublished) {
    return NextResponse.json(
      { error: 'No published exam found with this code.' },
      { status: 404 }
    );
  }

  const user = await getSessionUser();
  const teacher = store.users.find((u) => u.id === exam.teacherId);
  const { mcqTotal, saqTotal, totalMarks } = computeExamTotals(exam.questions);

  const existingAttempt =
    user && user.role === 'student'
      ? store.attempts.find(
          (a) => a.examId === exam.id && a.studentId === user.id
        )
      : undefined;

  return NextResponse.json({
    exam: {
      id: exam.id,
      code: exam.code,
      title: exam.title,
      subject: exam.subject,
      description: exam.description,
      teacherName: teacher?.name || 'NCIT Faculty',
      durationMinutes: exam.durationMinutes,
      passingMarks: exam.passingMarks,
      maxTabSwitches: exam.maxTabSwitches,
      autoSubmitOnTabLimit: Boolean(exam.autoSubmitOnTabLimit),
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      mcqCount: exam.questions.filter((q) => q.type === 'MCQ').length,
      saqCount: exam.questions.filter((q) => q.type === 'SAQ').length,
      mcqTotal,
      saqTotal,
      totalMarks,
    },
    existingAttempt: existingAttempt
      ? {
          id: existingAttempt.id,
          status: existingAttempt.status,
          expiresAt: existingAttempt.expiresAt,
        }
      : null,
  });
}
