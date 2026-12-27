import type { AnswerItem, Attempt, Exam } from './types';
import { computeExamTotals } from './utils';

export function gradeAttemptOnSubmit(
  exam: Exam,
  attempt: Attempt,
  incomingAnswers?: AnswerItem[],
  autoSubmitted = false,
  autoSubmitReason?: 'timeout' | 'tab_limit'
): Attempt {
  const validQuestionMap = new Map(exam.questions.map((q) => [q.id, q]));
  const answerMap = new Map<string, AnswerItem>();

  for (const a of attempt.answers) {
    if (validQuestionMap.has(a.questionId)) {
      answerMap.set(a.questionId, { ...a });
    }
  }

  if (incomingAnswers) {
    for (const a of incomingAnswers) {
      if (!a || typeof a.questionId !== 'string') continue;
      const q = validQuestionMap.get(a.questionId);
      if (!q) continue;

      if (q.type === 'MCQ') {
        const optValid =
          typeof a.selectedOptionId === 'string' &&
          Boolean(q.options?.some((o) => o.id === a.selectedOptionId));
        answerMap.set(q.id, {
          ...answerMap.get(q.id),
          questionId: q.id,
          selectedOptionId: optValid ? a.selectedOptionId : undefined,
        });
      } else {
        const text =
          typeof a.textAnswer === 'string' ? a.textAnswer.slice(0, 10000) : '';
        answerMap.set(q.id, {
          ...answerMap.get(q.id),
          questionId: q.id,
          textAnswer: text,
        });
      }
    }
  }

  let mcqScore = 0;
  let hasSaq = false;
  const gradedAnswers: AnswerItem[] = [];

  for (const q of exam.questions) {
    const existing = answerMap.get(q.id);
    if (q.type === 'MCQ') {
      const selected = existing?.selectedOptionId;
      const isCorrect = Boolean(selected && selected === q.correctOptionId);
      const marksAwarded = isCorrect ? q.marks : 0;
      mcqScore += marksAwarded;
      gradedAnswers.push({
        questionId: q.id,
        selectedOptionId: selected,
        isCorrect,
        marksAwarded,
      });
    } else {
      hasSaq = true;
      gradedAnswers.push({
        questionId: q.id,
        textAnswer: (existing?.textAnswer ?? '').slice(0, 10000),
        marksAwarded: undefined,
        feedback: undefined,
      });
    }
  }

  const { mcqTotal, saqTotal, totalMarks } = computeExamTotals(exam.questions);

  return {
    ...attempt,
    answers: gradedAnswers,
    submittedAt: new Date().toISOString(),
    autoSubmitted,
    autoSubmitReason: autoSubmitted ? autoSubmitReason || 'timeout' : undefined,
    status: hasSaq ? 'submitted' : 'graded',
    mcqScore,
    mcqTotal,
    saqScore: 0,
    saqTotal,
    totalScore: mcqScore,
    totalMarks,
  };
}

export function applyTeacherSaqGrades(
  exam: Exam,
  attempt: Attempt,
  saqGrades: Array<{ questionId: string; marksAwarded: number; feedback?: string }>
): Attempt {
  const gradeMap = new Map(
    saqGrades
      .filter((g) => g && typeof g.questionId === 'string')
      .map((g) => [g.questionId, g])
  );
  let mcqScore = 0;
  let saqScore = 0;
  const updatedAnswers: AnswerItem[] = [];
  const existingMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  for (const q of exam.questions) {
    const existing = existingMap.get(q.id) ?? { questionId: q.id };
    if (q.type === 'MCQ') {
      const awarded = existing.marksAwarded ?? 0;
      mcqScore += awarded;
      updatedAnswers.push(existing);
    } else {
      const incoming = gradeMap.get(q.id);
      let awarded = existing.marksAwarded;
      let feedback = existing.feedback;
      if (incoming !== undefined) {
        const numeric = Number(incoming.marksAwarded);
        const safeNum = Number.isFinite(numeric) ? numeric : 0;
        const clamped = Math.max(0, Math.min(q.marks, safeNum));
        awarded = Math.round(clamped * 100) / 100;
        feedback =
          typeof incoming.feedback === 'string'
            ? incoming.feedback.trim().slice(0, 1000) || undefined
            : undefined;
      }
      saqScore += awarded ?? 0;
      updatedAnswers.push({
        ...existing,
        marksAwarded: awarded,
        feedback,
      });
    }
  }

  const { mcqTotal, saqTotal, totalMarks } = computeExamTotals(exam.questions);
  const allSaqsGraded = exam.questions
    .filter((q) => q.type === 'SAQ')
    .every((q) => {
      const ans = updatedAnswers.find((a) => a.questionId === q.id);
      return typeof ans?.marksAwarded === 'number';
    });

  return {
    ...attempt,
    answers: updatedAnswers,
    status: allSaqsGraded ? 'graded' : 'submitted',
    mcqScore,
    mcqTotal,
    saqScore: Math.round(saqScore * 100) / 100,
    saqTotal,
    totalScore: Math.round((mcqScore + saqScore) * 100) / 100,
    totalMarks,
  };
}
