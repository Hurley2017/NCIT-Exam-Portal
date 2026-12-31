import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  ensureEmsSchema,
  getEmsSql,
  mapPracticalSubmission,
  mapSubject,
  newId,
} from '@/lib/ems-db';
import {
  deletePrivateBlob,
  isBlobConfigured,
  uploadPrivateBlob,
  validateUploadFile,
} from '@/lib/storage';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'student') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const subRows = await sql`SELECT * FROM ncit_subjects WHERE id = ${subjectId}`;
  if (subRows.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }
  const subject = mapSubject(subRows[0]);
  if (subject.examMode === 'theory') {
    return NextResponse.json(
      { error: 'This subject is configured as Theory Exam only.' },
      { status: 403 }
    );
  }

  const enrolled = await sql`
    SELECT id FROM ncit_enrollments WHERE student_id = ${user.id} AND course_id = ${subject.courseId}
  `;
  if (enrolled.length === 0) {
    return NextResponse.json({ error: 'You are not enrolled in this course.' }, { status: 403 });
  }

  try {
    const form = await req.formData();
    const fileEntry = form.get('file');
    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ error: 'Please select a file to upload.' }, { status: 400 });
    }

    const validation = validateUploadFile(fileEntry);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    if (!isBlobConfigured()) {
      return NextResponse.json(
        { error: 'File storage (Vercel Blob) is not configured yet.' },
        { status: 503 }
      );
    }

    const existingRows = await sql`
      SELECT * FROM ncit_practical_submissions
      WHERE subject_id = ${subjectId} AND student_id = ${user.id}
    `;

    if (existingRows.length > 0 && existingRows[0].status === 'approved') {
      return NextResponse.json(
        { error: 'This practical submission has already been approved and cannot be overwritten.' },
        { status: 409 }
      );
    }

    const uploaded = await uploadPrivateBlob('submissions', fileEntry, validation.safeName);
    const now = new Date().toISOString();

    if (existingRows.length > 0) {
      const oldPath = existingRows[0].file_pathname ? String(existingRows[0].file_pathname) : null;
      const updated = await sql`
        UPDATE ncit_practical_submissions
        SET
          file_pathname = ${uploaded.pathname},
          file_name = ${validation.safeName},
          file_size = ${uploaded.size},
          file_type = ${uploaded.contentType},
          uploaded_at = ${now},
          file_purged_at = NULL,
          status = 'submitted'
        WHERE id = ${String(existingRows[0].id)}
        RETURNING *
      `;
      if (oldPath) await deletePrivateBlob(oldPath);
      return NextResponse.json({ submission: mapPracticalSubmission(updated[0]) });
    }

    const inserted = await sql`
      INSERT INTO ncit_practical_submissions (
        id, subject_id, course_id, student_id,
        file_pathname, file_name, file_size, file_type,
        uploaded_at, status, max_marks
      )
      VALUES (
        ${newId('pr')}, ${subjectId}, ${subject.courseId}, ${user.id},
        ${uploaded.pathname}, ${validation.safeName}, ${uploaded.size}, ${uploaded.contentType},
        ${now}, 'submitted', ${subject.practicalMaxMarks || 25}
      )
      RETURNING *
    `;

    return NextResponse.json({ submission: mapPracticalSubmission(inserted[0]) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to upload practical file.' }, { status: 500 });
  }
}
