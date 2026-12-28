import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { escapeCsvCell } from '@/lib/utils';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const format = req.nextUrl.searchParams.get('format') === 'detailed' ? 'detailed' : 'summary';

  const store = await getStore();
  const exam = store.exams.find(
    (e) => e.id === id && (user.role === 'admin' || e.teacherId === user.id)
  );
  if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 });

  const creator = store.users.find((u) => u.id === exam.teacherId);
  const teacherName = creator?.name || 'Unknown Teacher';
  const teacherLoginId = creator?.loginId || '';

  const attempts = store.attempts
    .filter((a) => a.examId === exam.id)
    .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt));

  const safeSlug = exam.code.replace(/[^A-Z0-9-]/gi, '_');

  if (format === 'detailed') {
    const header = [
      'Exam Code',
      'Exam Title',
      'Subject',
      'Created By Teacher',
      'Teacher ID',
      'Attempt ID',
      'Student Name',
      'Roll / Student ID',
      'Attempt Status',
      'Started At',
      'Submitted At',
      'Tab Switches',
      'Auto Submitted',
      'Question #',
      'Question Type',
      'Question Prompt',
      'Max Marks',
      'Options / Model Answer',
      'Student Input / Answer',
      'Correct Answer',
      'Is Correct',
      'Marks Awarded',
      'Teacher Feedback',
      'Attempt MCQ Score',
      'Attempt SAQ Score',
      'Attempt Total Score',
      'Attempt Total Marks',
      'Attempt Outcome',
    ];

    const rows: string[] = [];
    for (const a of attempts) {
      const answerMap = new Map(a.answers.map((ans) => [ans.questionId, ans]));
      const outcome =
        a.status === 'graded'
          ? a.totalScore >= exam.passingMarks
            ? 'PASS'
            : 'FAIL'
          : a.status.toUpperCase();

      exam.questions.forEach((q, idx) => {
        const ans = answerMap.get(q.id);
        let optionsOrModel = '';
        let studentInput = '(Not answered)';
        let correctText = '';
        let isCorrectLabel = '';

        if (q.type === 'MCQ') {
          optionsOrModel = (q.options || [])
            .map((o, oi) => `${String.fromCharCode(65 + oi)}) ${o.text}`)
            .join(' | ');
          const selectedOpt = q.options?.find((o) => o.id === ans?.selectedOptionId);
          const correctOpt = q.options?.find((o) => o.id === q.correctOptionId);
          studentInput = selectedOpt ? selectedOpt.text : '(Not answered)';
          correctText = correctOpt ? correctOpt.text : '';
          isCorrectLabel = !ans?.selectedOptionId
            ? 'Unanswered'
            : ans.isCorrect
            ? 'Yes'
            : 'No';
        } else {
          optionsOrModel = q.modelAnswer ? `Model: ${q.modelAnswer}` : '';
          studentInput = ans?.textAnswer?.trim() ? ans.textAnswer.trim() : '(Not answered)';
          correctText = 'Manual Grading';
          isCorrectLabel =
            a.status === 'graded'
              ? typeof ans?.marksAwarded === 'number'
                ? 'Graded'
                : 'Unmarked'
              : 'Pending Review';
        }

        const marksAwarded =
          q.type === 'SAQ' && a.status !== 'graded' && typeof ans?.marksAwarded !== 'number'
            ? 'PENDING'
            : ans?.marksAwarded ?? 0;

        rows.push(
          [
            exam.code,
            exam.title,
            exam.subject,
            teacherName,
            teacherLoginId,
            a.id,
            a.studentName,
            a.studentRoll || '',
            a.status,
            a.startedAt,
            a.submittedAt || '',
            a.tabSwitchCount,
            a.autoSubmitted ? a.autoSubmitReason || 'yes' : 'no',
            `Q${idx + 1}`,
            q.type,
            q.prompt,
            q.marks,
            optionsOrModel,
            studentInput,
            correctText,
            isCorrectLabel,
            marksAwarded,
            ans?.feedback || '',
            a.mcqScore,
            a.status === 'graded' ? a.saqScore : 'PENDING',
            a.totalScore,
            a.totalMarks,
            outcome,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    }

    // Prefix UTF-8 BOM so Excel displays Bengali/Unicode characters cleanly
    const csv = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ncit-${safeSlug}-detailed-answers.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const header = [
    'Exam Code',
    'Created By Teacher',
    'Teacher ID',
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
      exam.code,
      teacherName,
      teacherLoginId,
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

  const csv = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ncit-${safeSlug}-results.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
