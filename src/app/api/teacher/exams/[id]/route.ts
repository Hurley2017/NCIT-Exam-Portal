import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore, updateStore } from '@/lib/store';
import { computeExamTotals, generateId } from '@/lib/utils';
import type { Question } from '@/lib/types';

function normalizeQuestions(rawQuestions: unknown): Question[] {
  if (!Array.isArray(rawQuestions)) return [];
  const normalized: Question[] = [];

  for (const rq of rawQuestions) {
    if (!rq || typeof rq !== 'object') continue;
    const item = rq as Record<string, unknown>;
    const type = item.type === 'SAQ' ? 'SAQ' : 'MCQ';
    const prompt = String(item.prompt || '').trim().slice(0, 2000);
    const marksRaw = Number(item.marks);
    const marks = Number.isFinite(marksRaw) ? Math.max(1, Math.min(100, marksRaw)) : 1;
    const id = item.id ? String(item.id).slice(0, 64) : generateId(type === 'MCQ' ? 'q_mcq' : 'q_saq');

    if (!prompt) continue;

    if (type === 'MCQ') {
      const rawOpts = Array.isArray(item.options) ? item.options.slice(0, 6) : [];
      const options = rawOpts
        .map((o) => {
          if (!o || typeof o !== 'object') return null;
          const opt = o as Record<string, unknown>;
          const text = String(opt.text || '').trim().slice(0, 500);
          if (!text) return null;
          return {
            id: opt.id ? String(opt.id).slice(0, 64) : generateId('opt'),
            text,
          };
        })
        .filter((o): o is { id: string; text: string } => Boolean(o));

      if (options.length < 2) continue;

      const requestedCorrect = String(item.correctOptionId || '');
      const correctOptionId = options.some((o) => o.id === requestedCorrect)
        ? requestedCorrect
        : options[0].id;

      normalized.push({
        id,
        type: 'MCQ',
        prompt,
        marks,
        options,
        correctOptionId,
      });
    } else {
      normalized.push({
        id,
        type: 'SAQ',
        prompt,
        marks,
        modelAnswer: item.modelAnswer ? String(item.modelAnswer).trim() : undefined,
      });
    }
  }

  return normalized;
}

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
  return NextResponse.json({
    exam: {
      ...exam,
      teacherName: creator?.name || 'Unknown Teacher',
      teacherLoginId: creator?.loginId || '',
    },
  });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  try {
    const body = await req.json();

    const updated = await updateStore((store) => {
      const idx = store.exams.findIndex((e) => e.id === id && (user.role === 'admin' || e.teacherId === user.id));
      if (idx === -1) return null;

      const existing = store.exams[idx];
      const questions =
        body.questions !== undefined
          ? normalizeQuestions(body.questions)
          : existing.questions;

      if (questions.length === 0) {
        return { error: 'Exam must contain at least one valid question.' } as const;
      }

      const { totalMarks } = computeExamTotals(questions);
      const nextPassing =
        body.passingMarks !== undefined
          ? Math.max(0, Math.min(totalMarks, Number(body.passingMarks) || 0))
          : Math.min(existing.passingMarks, totalMarks);

      const nextExam = {
        ...existing,
        title: body.title !== undefined ? String(body.title).trim() || existing.title : existing.title,
        subject: body.subject !== undefined ? String(body.subject).trim() || existing.subject : existing.subject,
        description:
          body.description !== undefined
            ? String(body.description).trim() || undefined
            : existing.description,
        durationMinutes:
          body.durationMinutes !== undefined
            ? Math.max(1, Math.min(360, Number(body.durationMinutes) || existing.durationMinutes))
            : existing.durationMinutes,
        passingMarks: nextPassing,
        shuffleQuestions:
          body.shuffleQuestions !== undefined
            ? Boolean(body.shuffleQuestions)
            : existing.shuffleQuestions,
        shuffleOptions:
          body.shuffleOptions !== undefined
            ? Boolean(body.shuffleOptions)
            : existing.shuffleOptions,
        maxTabSwitches:
          body.maxTabSwitches !== undefined
            ? Math.max(1, Math.min(20, Number(body.maxTabSwitches) || 3))
            : existing.maxTabSwitches,
        autoSubmitOnTabLimit:
          body.autoSubmitOnTabLimit !== undefined
            ? Boolean(body.autoSubmitOnTabLimit)
            : Boolean(existing.autoSubmitOnTabLimit),
        isPublished:
          body.isPublished !== undefined ? Boolean(body.isPublished) : existing.isPublished,
        questions,
        updatedAt: new Date().toISOString(),
      };

      store.exams[idx] = nextExam;
      return { exam: nextExam } as const;
    });

    if (!updated) {
      return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
    }
    if ('error' in updated) {
      return NextResponse.json({ error: updated.error }, { status: 400 });
    }

    return NextResponse.json({ exam: updated.exam });
  } catch {
    return NextResponse.json({ error: 'Unable to update exam' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await context.params;
  const deleted = await updateStore((store) => {
    const idx = store.exams.findIndex((e) => e.id === id && (user.role === 'admin' || e.teacherId === user.id));
    if (idx === -1) return false;
    store.exams.splice(idx, 1);
    store.attempts = store.attempts.filter((a) => a.examId !== id);
    return true;
  });

  if (!deleted) {
    return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
