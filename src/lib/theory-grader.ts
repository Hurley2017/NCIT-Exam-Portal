import { getEmsSql, mapBankQuestion, mapTheoryAttempt } from './ems-db';
import type { TheoryAnswer, TheoryAttempt } from './ems-types';

export async function finalizeTheoryAttempt(
  attemptId: string,
  incomingAnswers?: TheoryAnswer[],
  autoSubmitted = false
): Promise<TheoryAttempt | null> {
  const sql = getEmsSql();
  const attRows = await sql`SELECT * FROM ncit_theory_attempts WHERE id = ${attemptId}`;
  if (attRows.length === 0) return null;
  const att = mapTheoryAttempt(attRows[0]);
  if (att.status !== 'in_progress') return att;

  const qRows = await sql`
    SELECT * FROM ncit_question_bank WHERE subject_id = ${att.subjectId} AND type = 'MCQ'
  `;
  const mcqs = qRows.map((r) => mapBankQuestion(r));

  const ansMap = new Map<string, string | undefined>();
  for (const a of att.answers) ansMap.set(a.questionId, a.selectedOptionId);
  if (incomingAnswers) {
    for (const a of incomingAnswers) {
      if (a && typeof a.questionId === 'string') {
        ansMap.set(a.questionId, a.selectedOptionId);
      }
    }
  }

  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let obtainedMarks = 0;
  let totalMarks = 0;
  const normalizedAnswers: TheoryAnswer[] = [];

  for (const q of mcqs) {
    totalMarks += q.marks;
    const selected = ansMap.get(q.id);
    const validSelected =
      selected && q.options?.some((o) => o.id === selected) ? selected : undefined;

    normalizedAnswers.push({ questionId: q.id, selectedOptionId: validSelected });

    if (!validSelected) {
      unansweredCount++;
    } else if (validSelected === q.correctOptionId) {
      correctCount++;
      obtainedMarks += q.marks;
    } else {
      wrongCount++;
    }
  }

  const finalMarks = Math.round(obtainedMarks * 100) / 100;
  const finalTotal = Math.round(totalMarks * 100) / 100;
  const now = new Date().toISOString();
  // MCQ-only Theory exams are auto-graded and finalized immediately (no manual approval required).
  const updated = await sql`
    UPDATE ncit_theory_attempts
    SET
      answers = ${JSON.stringify(normalizedAnswers)}::jsonb,
      submitted_at = ${now},
      auto_submitted = ${autoSubmitted},
      total_questions = ${mcqs.length},
      correct_count = ${correctCount},
      wrong_count = ${wrongCount},
      unanswered_count = ${unansweredCount},
      obtained_marks = ${finalMarks},
      total_marks = ${finalTotal},
      status = 'approved',
      approved_marks = ${finalMarks},
      approved_by = 'AUTO_GRADED',
      approved_at = ${now}
    WHERE id = ${attemptId}
    RETURNING *
  `;
  return mapTheoryAttempt(updated[0]);
}
