import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { computeExamTotals } from '@/lib/utils';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const store = await getStore();
  const attemptedExamIds = new Set(
    store.attempts
      .filter((a) => a.studentId === user.id && a.status !== 'in_progress')
      .map((a) => a.examId)
  );

  const exams = store.exams
    .filter((e) => e.isPublished && !attemptedExamIds.has(e.id))
    .map((e) => {
      const totals = computeExamTotals(e.questions);
      const teacher = store.users.find((u) => u.id === e.teacherId);
      const inProgress = store.attempts.find(
        (a) => a.examId === e.id && a.studentId === user.id && a.status === 'in_progress'
      );
      return {
        id: e.id,
        code: e.code,
        title: e.title,
        subject: e.subject,
        teacherName: teacher?.name || 'NCIT Faculty',
        durationMinutes: e.durationMinutes,
        mcqCount: e.questions.filter((q) => q.type === 'MCQ').length,
        saqCount: e.questions.filter((q) => q.type === 'SAQ').length,
        totalMarks: totals.totalMarks,
        inProgress: Boolean(inProgress),
      };
    })
    .slice(0, 6);

  return NextResponse.json({ exams });
}
