import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore, updateStore } from '@/lib/store';
import { computeExamTotals, generateExamCode, generateId } from '@/lib/utils';
import type { Exam, Question } from '@/lib/types';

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

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const store = await getStore();
  const userMap = new Map(store.users.map((u) => [u.id, u]));
  const exams = store.exams
    .filter((e) => (user.role === 'admin' || e.teacherId === user.id))
    .map((e) => {
      const attempts = store.attempts.filter((a) => a.examId === e.id);
      const totals = computeExamTotals(e.questions);
      const creator = userMap.get(e.teacherId);
      return {
        ...e,
        teacherName: creator?.name || 'Unknown Teacher',
        teacherLoginId: creator?.loginId || '',
        teacherRole: creator?.role || 'teacher',
        totalMarks: totals.totalMarks,
        mcqCount: e.questions.filter((q) => q.type === 'MCQ').length,
        saqCount: e.questions.filter((q) => q.type === 'SAQ').length,
        submissionCount: attempts.filter((a) => a.status !== 'in_progress').length,
        pendingGradeCount: attempts.filter((a) => a.status === 'submitted').length,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({ exams, viewerRole: user.role });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const title = String(body.title || '').trim().slice(0, 160);
    const subject = String(body.subject || '').trim().slice(0, 40);
    const description = body.description ? String(body.description).trim().slice(0, 1000) : undefined;
    const durationMinutes = Math.max(1, Math.min(360, Number(body.durationMinutes) || 30));
    const maxTabSwitches = Math.max(1, Math.min(20, Number(body.maxTabSwitches) || 3));
    const autoSubmitOnTabLimit = Boolean(body.autoSubmitOnTabLimit ?? false);
    const shuffleQuestions = Boolean(body.shuffleQuestions ?? true);
    const shuffleOptions = Boolean(body.shuffleOptions ?? true);
    const isPublished = Boolean(body.isPublished ?? false);
    const questions = normalizeQuestions(body.questions).slice(0, 100);

    if (!title || !subject) {
      return NextResponse.json(
        { error: 'Exam title and subject are required.' },
        { status: 400 }
      );
    }

    if (questions.length === 0) {
      return NextResponse.json(
        { error: 'Please add at least one valid question (MCQ with 2+ options or SAQ).' },
        { status: 400 }
      );
    }

    const { totalMarks } = computeExamTotals(questions);
    const passingMarks = Math.max(
      0,
      Math.min(totalMarks, Number(body.passingMarks ?? Math.ceil(totalMarks * 0.4)))
    );

    const created = await updateStore((store) => {
      let code = generateExamCode(subject);
      while (store.exams.some((e) => e.code === code)) {
        code = generateExamCode(subject);
      }

      const now = new Date().toISOString();
      const exam: Exam = {
        id: generateId('exm'),
        code,
        title,
        subject,
        description,
        teacherId: user.id,
        durationMinutes,
        passingMarks,
        shuffleQuestions,
        shuffleOptions,
        maxTabSwitches,
        autoSubmitOnTabLimit,
        isPublished,
        questions,
        createdAt: now,
        updatedAt: now,
      };
      store.exams.push(exam);
      return exam;
    });

    return NextResponse.json({ exam: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Unable to create exam.' },
      { status: 500 }
    );
  }
}
