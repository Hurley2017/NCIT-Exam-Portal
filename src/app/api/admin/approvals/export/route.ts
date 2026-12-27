import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';
import { escapeCsvCell } from '@/lib/utils';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await ensureEmsSchema();
  const sql = getEmsSql();

  const [theoryRows, practicalRows] = await Promise.all([
    sql`
      SELECT
        u.student_id AS enrollment_number, u.name AS student_name,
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
    `,
    sql`
      SELECT
        u.student_id AS enrollment_number, u.name AS student_name,
        c.code AS course_code, s.code AS subject_code, s.name AS subject_name,
        p.status, p.obtained_marks, p.max_marks, p.file_name,
        p.file_purged_at, p.admin_remarks, p.uploaded_at, p.approved_at
      FROM ncit_practical_submissions p
      INNER JOIN ncit_users u ON u.id = p.student_id
      INNER JOIN ncit_courses c ON c.id = p.course_id
      INNER JOIN ncit_subjects s ON s.id = p.subject_id
      ORDER BY p.uploaded_at DESC
    `,
  ]);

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

  const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="ncit-ems-results.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
