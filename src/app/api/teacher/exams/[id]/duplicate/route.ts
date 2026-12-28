import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { updateStore } from '@/lib/store';
import { generateExamCode, generateId } from '@/lib/utils';
import type { Exam } from '@/lib/types';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  const cloned = await updateStore((store) => {
    const source = store.exams.find(
      (e) => e.id === id && (user.role === 'admin' || e.teacherId === user.id)
    );
    if (!source) return null;

    let code = generateExamCode(source.subject);
    while (store.exams.some((e) => e.code === code)) {
      code = generateExamCode(source.subject);
    }

    const now = new Date().toISOString();
    const copy: Exam = {
      ...source,
      id: generateId('exm'),
      code,
      title: `${source.title} (Copy)`,
      teacherId: user.id,
      isPublished: false,
      questions: source.questions.map((q) => ({
        ...q,
        id: generateId(q.type === 'MCQ' ? 'q_mcq' : 'q_saq'),
        options: q.options?.map((o) => ({ ...o })),
      })),
      createdAt: now,
      updatedAt: now,
    };
    store.exams.push(copy);
    return copy;
  });

  if (!cloned) {
    return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
  }
  return NextResponse.json({ exam: cloned }, { status: 201 });
}
