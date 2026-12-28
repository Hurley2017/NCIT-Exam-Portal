import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';
import { escapeCsvCell } from '@/lib/utils';
import type { McqOption } from '@/lib/types';

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const format = req.nextUrl.searchParams.get('format') === 'detailed' ? 'detailed' : 'summary';
  const courseId = req.nextUrl.searchParams.get('courseId') || '';
  const statusFilter = req.nextUrl.searchParams.get('status') || '';

  await ensureEmsSchema();
  const sql = getEmsSql();

  if (format === 'detailed') {
    const theoryRowsRaw =
      user.role === 'admin'
        ? await sql`
            SELECT
              t.id, t.course_id, t.subject_id, t.status, t.question_order, t.answers,
              t.started_at, t.submitted_at, t.auto_submitted, t.tab_switch_count,
              t.obtained_marks, t.approved_marks, t.total_marks, t.admin_remarks,
              u.student_id AS enrollment_number, u.name AS student_name,
              c.code AS course_code, c.name AS course_name,
              s.code AS subject_code, s.name AS subject_name
            FROM ncit_theory_attempts t
            INNER JOIN ncit_users u ON u.id = t.student_id
            INNER JOIN ncit_courses c ON c.id = t.course_id
            INNER JOIN ncit_subjects s ON s.id = t.subject_id
            WHERE t.status <> 'in_progress'
            ORDER BY t.submitted_at DESC
          `
        : await sql`
            SELECT
              t.id, t.course_id, t.subject_id, t.status, t.question_order, t.answers,
              t.started_at, t.submitted_at, t.auto_submitted, t.tab_switch_count,
              t.obtained_marks, t.approved_marks, t.total_marks, t.admin_remarks,
              u.student_id AS enrollment_number, u.name AS student_name,
              c.code AS course_code, c.name AS course_name,
              s.code AS subject_code, s.name AS subject_name
            FROM ncit_theory_attempts t
            INNER JOIN ncit_users u ON u.id = t.student_id
            INNER JOIN ncit_courses c ON c.id = t.course_id
            INNER JOIN ncit_subjects s ON s.id = t.subject_id
            WHERE t.status <> 'in_progress'
              AND (c.created_by = ${user.id} OR s.created_by = ${user.id})
            ORDER BY t.submitted_at DESC
          `;

    let theoryRows = theoryRowsRaw;
    if (courseId) theoryRows = theoryRows.filter((r) => String(r.course_id) === courseId);
    if (statusFilter === 'submitted' || statusFilter === 'approved') {
      theoryRows = theoryRows.filter((r) => String(r.status) === statusFilter);
    }

    const questionRows = await sql`
      SELECT id, subject_id, prompt, marks, options, correct_option_id
      FROM ncit_question_bank
      WHERE type = 'MCQ'
      ORDER BY created_at ASC
    `;

    const qById = new Map<
      string,
      {
        id: string;
        subjectId: string;
        prompt: string;
        marks: number;
        options: McqOption[];
        correctOptionId: string;
      }
    >();
    const qIdsBySubject = new Map<string, string[]>();

    for (const q of questionRows) {
      const qid = String(q.id);
      const sid = String(q.subject_id);
      qById.set(qid, {
        id: qid,
        subjectId: sid,
        prompt: String(q.prompt),
        marks: Number(q.marks ?? 1),
        options: Array.isArray(q.options) ? (q.options as McqOption[]) : [],
        correctOptionId: String(q.correct_option_id || ''),
      });
      const list = qIdsBySubject.get(sid) ?? [];
      list.push(qid);
      qIdsBySubject.set(sid, list);
    }

    const header = [
      'Course Code',
      'Course Name',
      'Subject Code',
      'Subject Name',
      'Enrollment Number',
      'Student Name',
      'Attempt Status',
      'Started At',
      'Submitted At',
      'Tab Switches',
      'Auto Submitted',
      'Question #',
      'Question Prompt',
      'Max Marks',
      'Options',
      'Student Selected Answer',
      'Correct Answer',
      'Result',
      'Marks Awarded',
      'Attempt Obtained Marks',
      'Attempt Approved Marks',
      'Attempt Total Marks',
      'Admin Remarks',
    ];

    const rows: string[] = [];
    for (const r of theoryRows) {
      const answersRaw = Array.isArray(r.answers)
        ? (r.answers as Array<{ questionId?: string; selectedOptionId?: string }>)
        : [];
      const ansMap = new Map(
        answersRaw.map((a) => [String(a.questionId || ''), a.selectedOptionId ? String(a.selectedOptionId) : ''])
      );
      const orderRaw = Array.isArray(r.question_order)
        ? (r.question_order as string[]).map(String)
        : [];
      const orderedIds =
        orderRaw.length > 0 ? orderRaw : qIdsBySubject.get(String(r.subject_id)) ?? [];

      orderedIds.forEach((qid, idx) => {
        const q = qById.get(qid);
        if (!q) return;
        const selectedOptId = ansMap.get(qid) || '';
        const selectedOpt = q.options.find((o) => o.id === selectedOptId);
        const correctOpt = q.options.find((o) => o.id === q.correctOptionId);
        const isCorrect = Boolean(selectedOptId && selectedOptId === q.correctOptionId);
        const resultLabel = !selectedOptId ? 'Unanswered' : isCorrect ? 'Correct' : 'Wrong';
        const marksAwarded = isCorrect ? q.marks : 0;
        const optsText = q.options
          .map((o, oi) => `${String.fromCharCode(65 + oi)}) ${o.text}`)
          .join(' | ');

        rows.push(
          [
            r.course_code,
            r.course_name,
            r.subject_code,
            r.subject_name,
            r.enrollment_number,
            r.student_name,
            r.status,
            r.started_at || '',
            r.submitted_at || '',
            r.tab_switch_count ?? 0,
            r.auto_submitted ? 'yes' : 'no',
            `Q${idx + 1}`,
            q.prompt,
            q.marks,
            optsText,
            selectedOpt ? selectedOpt.text : '(Not answered)',
            correctOpt ? correctOpt.text : '',
            resultLabel,
            marksAwarded,
            r.obtained_marks ?? 0,
            r.approved_marks ?? '',
            r.total_marks ?? 0,
            r.admin_remarks || '',
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    }

    const csv = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ncit-ems-theory-detailed-answers.csv"',
        'Cache-Control': 'no-store',
      },
    });
  }

  const [theoryRaw, practicalRaw] = await Promise.all([
    user.role === 'admin'
      ? sql`
          SELECT
            t.course_id, u.student_id AS enrollment_number, u.name AS student_name,
            c.code AS course_code, s.code AS subject_code, s.name AS subject_name,
            t.status, t.correct_count, t.wrong_count, t.obtained_marks,
            t.approved_marks, t.total_marks, t.tab_switch_count, t.admin_remarks,
            t.submitted_at, t.approved_at
          FROM ncit_theory_attempts t
          INNER JOIN ncit_users u ON u.id = t.student_id
          INNER JOIN ncit_courses c ON c.id = t.course_id
          INNER JOIN ncit_subjects s ON s.id = t.subject_id
          WHERE t.status <> 'in_progress'
          ORDER BY t.submitted_at DESC
        `
      : sql`
          SELECT
            t.course_id, u.student_id AS enrollment_number, u.name AS student_name,
            c.code AS course_code, s.code AS subject_code, s.name AS subject_name,
            t.status, t.correct_count, t.wrong_count, t.obtained_marks,
            t.approved_marks, t.total_marks, t.tab_switch_count, t.admin_remarks,
            t.submitted_at, t.approved_at
          FROM ncit_theory_attempts t
          INNER JOIN ncit_users u ON u.id = t.student_id
          INNER JOIN ncit_courses c ON c.id = t.course_id
          INNER JOIN ncit_subjects s ON s.id = t.subject_id
          WHERE t.status <> 'in_progress'
            AND (c.created_by = ${user.id} OR s.created_by = ${user.id})
          ORDER BY t.submitted_at DESC
        `,
    user.role === 'admin'
      ? sql`
          SELECT
            p.course_id, u.student_id AS enrollment_number, u.name AS student_name,
            c.code AS course_code, s.code AS subject_code, s.name AS subject_name,
            p.status, p.obtained_marks, p.max_marks, p.file_name,
            p.file_purged_at, p.admin_remarks, p.uploaded_at, p.approved_at
          FROM ncit_practical_submissions p
          INNER JOIN ncit_users u ON u.id = p.student_id
          INNER JOIN ncit_courses c ON c.id = p.course_id
          INNER JOIN ncit_subjects s ON s.id = p.subject_id
          ORDER BY p.uploaded_at DESC
        `
      : sql`
          SELECT
            p.course_id, u.student_id AS enrollment_number, u.name AS student_name,
            c.code AS course_code, s.code AS subject_code, s.name AS subject_name,
            p.status, p.obtained_marks, p.max_marks, p.file_name,
            p.file_purged_at, p.admin_remarks, p.uploaded_at, p.approved_at
          FROM ncit_practical_submissions p
          INNER JOIN ncit_users u ON u.id = p.student_id
          INNER JOIN ncit_courses c ON c.id = p.course_id
          INNER JOIN ncit_subjects s ON s.id = p.subject_id
          WHERE (c.created_by = ${user.id} OR s.created_by = ${user.id})
          ORDER BY p.uploaded_at DESC
        `,
  ]);

  let theoryRows = theoryRaw;
  let practicalRows = practicalRaw;
  if (courseId) {
    theoryRows = theoryRows.filter((r) => String(r.course_id) === courseId);
    practicalRows = practicalRows.filter((r) => String(r.course_id) === courseId);
  }
  if (statusFilter === 'submitted' || statusFilter === 'approved') {
    theoryRows = theoryRows.filter((r) => String(r.status) === statusFilter);
    practicalRows = practicalRows.filter((r) => String(r.status) === statusFilter);
  }

  const header = [
    'Exam Type',
    'Enrollment Number',
    'Student Name',
    'Course Code',
    'Subject Code',
    'Subject Name',
    'Status',
    'Raw/Correct',
    'Wrong',
    'Final Obtained Marks',
    'Max Marks',
    'Notes / Remarks',
    'Submitted / Uploaded At',
    'Approved At',
  ];

  const rows: string[] = [];
  for (const r of theoryRows) {
    rows.push(
      [
        'THEORY',
        r.enrollment_number,
        r.student_name,
        r.course_code,
        r.subject_code,
        r.subject_name,
        r.status,
        r.correct_count,
        r.wrong_count,
        r.status === 'approved' ? r.approved_marks ?? r.obtained_marks : r.obtained_marks,
        r.total_marks,
        r.admin_remarks || '',
        r.submitted_at || '',
        r.approved_at || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const r of practicalRows) {
    rows.push(
      [
        'PRACTICAL',
        r.enrollment_number,
        r.student_name,
        r.course_code,
        r.subject_code,
        r.subject_name,
        r.status,
        r.file_purged_at ? 'FILE PURGED (>6mo)' : r.file_name || '',
        '',
        r.obtained_marks ?? '',
        r.max_marks,
        r.admin_remarks || '',
        r.uploaded_at || '',
        r.approved_at || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const csv = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="ncit-ems-results.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
