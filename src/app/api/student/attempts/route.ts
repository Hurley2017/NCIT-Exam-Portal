import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const store = await getStore();
  const attempts = store.attempts
    .filter((a) => a.studentId === user.id)
    .map((a) => {
      const exam = store.exams.find((e) => e.id === a.examId);
      return {
        ...a,
        examTitle: exam?.title || 'Deleted Exam',
        examSubject: exam?.subject || '—',
        examCode: exam?.code || '—',
        passingMarks: exam?.passingMarks ?? 0,
      };
    })
    .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt));

  return NextResponse.json({ attempts });
}
