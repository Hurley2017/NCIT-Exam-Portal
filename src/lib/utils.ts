import crypto from 'crypto';
import type { Exam, Question, StudentQuestion, Attempt } from './types';

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateExamCode(subject: string): string {
  const clean =
    subject
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'EXAM';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${clean}-${suffix}`;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function computeExamTotals(questions: Question[]): {
  mcqTotal: number;
  saqTotal: number;
  totalMarks: number;
} {
  let mcqTotal = 0;
  let saqTotal = 0;
  for (const q of questions) {
    const m = Number(q.marks) || 0;
    if (q.type === 'MCQ') {
      mcqTotal += m;
    } else {
      saqTotal += m;
    }
  }
  return { mcqTotal, saqTotal, totalMarks: mcqTotal + saqTotal };
}

export function sanitizeQuestionsForStudent(
  exam: Exam,
  attempt: Attempt
): StudentQuestion[] {
  const qMap = new Map(exam.questions.map((q) => [q.id, q]));
  const orderedIds =
    attempt.questionOrder.length > 0
      ? attempt.questionOrder
      : exam.questions.map((q) => q.id);

  const result: StudentQuestion[] = [];
  for (const qId of orderedIds) {
    const q = qMap.get(qId);
    if (!q) continue;
    let options = q.options;
    if (q.type === 'MCQ' && q.options) {
      const optOrder = attempt.optionOrderMap[q.id];
      if (optOrder && optOrder.length > 0) {
        const optMap = new Map(q.options.map((o) => [o.id, o]));
        options = optOrder
          .map((id) => optMap.get(id))
          .filter((o): o is { id: string; text: string } => Boolean(o));
      }
    }
    result.push({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      marks: q.marks,
      options,
    });
  }
  return result;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeLetterGrade(percentage: number): {
  grade: string;
  label: string;
  colorClass: string;
} {
  if (percentage >= 90)
    return { grade: 'A+', label: 'Outstanding', colorClass: 'text-emerald-700 bg-emerald-100' };
  if (percentage >= 80)
    return { grade: 'A', label: 'Excellent', colorClass: 'text-emerald-700 bg-emerald-100' };
  if (percentage >= 70)
    return { grade: 'B+', label: 'Very Good', colorClass: 'text-sky-700 bg-sky-100' };
  if (percentage >= 60)
    return { grade: 'B', label: 'Good', colorClass: 'text-sky-700 bg-sky-100' };
  if (percentage >= 50)
    return { grade: 'C', label: 'Satisfactory', colorClass: 'text-amber-800 bg-amber-100' };
  if (percentage >= 40)
    return { grade: 'D', label: 'Pass', colorClass: 'text-amber-800 bg-amber-100' };
  return { grade: 'F', label: 'Needs Improvement', colorClass: 'text-red-700 bg-red-100' };
}

/**
 * Escapes CSV cell values and guards against spreadsheet formula injection.
 */
export function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}
