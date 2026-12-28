import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { updateStore } from '@/lib/store';
import { applyTeacherSaqGrades } from '@/lib/grading';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const body = await req.json();
    const grades = Array.isArray(body.grades) ? body.grades : [];

    const result = await updateStore((store) => {
      const idx = store.attempts.findIndex((a) => a.id === id);
      if (idx === -1) return { status: 404, error: 'Attempt not found' } as const;

      const attempt = store.attempts[idx];
      const exam = store.exams.find(
        (e) => e.id === attempt.examId && (user.role === 'admin' || e.teacherId === user.id)
      );
      if (!exam) return { status: 403, error: 'Not authorized to grade this attempt' } as const;

      if (attempt.status === 'in_progress') {
        return { status: 400, error: 'Cannot grade an attempt still in progress' } as const;
      }

      const updated = applyTeacherSaqGrades(exam, attempt, grades);
      store.attempts[idx] = updated;
      return { status: 200, attempt: updated } as const;
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ attempt: result.attempt });
  } catch {
    return NextResponse.json({ error: 'Unable to save grades' }, { status: 500 });
  }
}
