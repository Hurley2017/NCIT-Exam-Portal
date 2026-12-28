import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';
import { getPrivateBlobStream } from '@/lib/storage';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { itemId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const rows = await sql`
    SELECT q.attachment_pathname, q.attachment_name, q.attachment_type, q.created_by AS question_created_by,
           s.course_id, s.created_by AS subject_created_by, c.created_by AS course_created_by
    FROM ncit_question_bank q
    INNER JOIN ncit_subjects s ON s.id = q.subject_id
    INNER JOIN ncit_courses c ON c.id = s.course_id
    WHERE q.id = ${itemId}
  `;
  if (rows.length === 0 || !rows[0].attachment_pathname) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  // Verify student is enrolled in the course; teachers can access their own course/subject papers; admin accesses all
  if (user.role === 'student') {
    const enrolled = await sql`
      SELECT id FROM ncit_enrollments
      WHERE student_id = ${user.id} AND course_id = ${rows[0].course_id}
    `;
    if (enrolled.length === 0) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  } else if (user.role === 'teacher') {
    const owns =
      String(rows[0].question_created_by || '') === user.id ||
      String(rows[0].subject_created_by || '') === user.id ||
      String(rows[0].course_created_by || '') === user.id;
    if (!owns) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  const pathname = String(rows[0].attachment_pathname);
  const blobRes = await getPrivateBlobStream(pathname);
  if (!blobRes || blobRes.statusCode !== 200 || !blobRes.stream) {
    return NextResponse.json({ error: 'File unavailable in storage.' }, { status: 404 });
  }

  const fileName = String(rows[0].attachment_name || 'question-paper').replace(/"/g, '');
  const contentType = String(rows[0].attachment_type || 'application/octet-stream');

  return new NextResponse(blobRes.stream, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
    },
  });
}
