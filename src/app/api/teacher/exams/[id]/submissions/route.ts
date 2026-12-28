import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  const store = await getStore();
  const exam = store.exams.find((e) => e.id === id && (user.role === 'admin' || e.teacherId === user.id));
  if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 });

  const creator = store.users.find((u) => u.id === exam.teacherId);
  const attempts = store.attempts
    .filter((a) => a.examId === exam.id)
    .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt));

  return NextResponse.json({
    exam: {
      ...exam,
      teacherName: creator?.name || 'Unknown Teacher',
      teacherLoginId: creator?.loginId || '',
    },
    attempts,
  });
}
