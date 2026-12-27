import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';
import { getPrivateBlobStream } from '@/lib/storage';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { submissionId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const rows = await sql`
    SELECT student_id, file_pathname, file_name, file_type, file_purged_at
    FROM ncit_practical_submissions
    WHERE id = ${submissionId}
  `;
  if (rows.length === 0) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }
  const sub = rows[0];

  if (user.role === 'student' && String(sub.student_id) !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (sub.file_purged_at || !sub.file_pathname) {
    return NextResponse.json(
      { error: 'This file was automatically deleted after the 6-month retention period.' },
      { status: 410 }
    );
  }

  const blobRes = await getPrivateBlobStream(String(sub.file_pathname));
  if (!blobRes || blobRes.statusCode !== 200 || !blobRes.stream) {
    return NextResponse.json({ error: 'File unavailable in storage.' }, { status: 404 });
  }

  const fileName = String(sub.file_name || 'answer-sheet').replace(/"/g, '');
  const contentType = String(sub.file_type || 'application/octet-stream');

  return new NextResponse(blobRes.stream, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
