import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { escapeCsvCell } from '@/lib/utils';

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

  const attempts = store.attempts
    .filter((a) => a.examId === exam.id)
    .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt));

  const header = [
    'Student Name',
    'Roll / ID',
    'Status',
    'MCQ Score',
    'MCQ Total',
    'SAQ Score',
    'SAQ Total',
    'Total Score',
    'Total Marks',
    'Percentage',
    'Pass/Fail',
    'Tab Switches',
    'Auto Submitted',
    'Started At',
    'Submitted At',
  ];

  const rows = attempts.map((a) => {
    const pct =
      a.totalMarks > 0 ? `${Math.round((a.totalScore / a.totalMarks) * 100)}%` : '0%';
    const outcome =
      a.status === 'graded'
        ? a.totalScore >= exam.passingMarks
          ? 'PASS'
          : 'FAIL'
        : a.status.toUpperCase();
    return [
      a.studentName,
      a.studentRoll || '',
      a.status,
      a.mcqScore,
      a.mcqTotal,
      a.status === 'graded' ? a.saqScore : 'PENDING',
      a.saqTotal,
      a.totalScore,
      a.totalMarks,
      a.status === 'graded' ? pct : 'PENDING',
      outcome,
      a.tabSwitchCount,
      a.autoSubmitted ? a.autoSubmitReason || 'yes' : 'no',
      a.startedAt,
      a.submittedAt || '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const safeSlug = exam.code.replace(/[^A-Z0-9-]/gi, '_');

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ncit-${safeSlug}-results.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
