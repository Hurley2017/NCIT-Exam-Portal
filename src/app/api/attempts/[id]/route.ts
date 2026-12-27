import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { sanitizeQuestionsForStudent } from '@/lib/utils';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  const store = await getStore();
  const attempt = store.attempts.find((a) => a.id === id);
  if (!attempt) return NextResponse.json({ error: 'Attempt not found' }, { status: 404 });

  const exam = store.exams.find((e) => e.id === attempt.examId);
  if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 });

  const isOwnerStudent = user.role === 'student' && attempt.studentId === user.id;
  const isOwnerTeacher = user.role === 'admin' || (user.role === 'teacher' && exam.teacherId === user.id);

  if (!isOwnerStudent && !isOwnerTeacher) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Never leak answers during an in-progress attempt for students
  if (isOwnerStudent && attempt.status === 'in_progress') {
    return NextResponse.json({
      attempt,
      exam: {
        id: exam.id,
        code: exam.code,
        title: exam.title,
        subject: exam.subject,
        durationMinutes: exam.durationMinutes,
        passingMarks: exam.passingMarks,
        maxTabSwitches: exam.maxTabSwitches,
        autoSubmitOnTabLimit: Boolean(exam.autoSubmitOnTabLimit),
      },
      questions: sanitizeQuestionsForStudent(exam, attempt),
    });
  }

  // After submission (or for teacher), include question review breakdown
  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const review = exam.questions.map((q) => {
    const ans = answerMap.get(q.id);
    return {
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      marks: q.marks,
      options: q.options,
      correctOptionId: q.type === 'MCQ' ? q.correctOptionId : undefined,
      modelAnswer: isOwnerTeacher ? q.modelAnswer : undefined,
      selectedOptionId: ans?.selectedOptionId,
      textAnswer: ans?.textAnswer,
      isCorrect: ans?.isCorrect,
      marksAwarded: ans?.marksAwarded,
      feedback: ans?.feedback,
    };
  });

  return NextResponse.json({
    attempt,
    exam: {
      id: exam.id,
      code: exam.code,
      title: exam.title,
      subject: exam.subject,
      durationMinutes: exam.durationMinutes,
      passingMarks: exam.passingMarks,
      maxTabSwitches: exam.maxTabSwitches,
    },
    review,
  });
}
