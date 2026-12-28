import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapBankQuestion } from '@/lib/ems-db';
import {
  deletePrivateBlob,
  isBlobConfigured,
  uploadPrivateBlob,
  validateUploadFile,
} from '@/lib/storage';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ questionId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { questionId } = await context.params;
  try {
    await ensureEmsSchema();
    const sql = getEmsSql();

    const rows = await sql`
      SELECT q.*, s.created_by AS subject_created_by, c.created_by AS course_created_by
      FROM ncit_question_bank q
      INNER JOIN ncit_subjects s ON s.id = q.subject_id
      INNER JOIN ncit_courses c ON c.id = s.course_id
      WHERE q.id = ${questionId}
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    }
    const curr = mapBankQuestion(rows[0]);
    if (
      user.role !== 'admin' &&
      curr.createdBy !== user.id &&
      String(rows[0].subject_created_by || '') !== user.id &&
      String(rows[0].course_created_by || '') !== user.id
    ) {
      return NextResponse.json(
        { error: 'Forbidden — You can only edit questions you own.' },
        { status: 403 }
      );
    }
    const now = new Date().toISOString();
    const contentType = req.headers.get('content-type') || '';

    // Support multipart update for Practical assignments with optional replacement file
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const promptRaw = String(form.get('prompt') || '').trim().slice(0, 3000);
      const prompt = promptRaw || curr.prompt;
      const marksRaw = Number(form.get('marks'));
      const marks = Number.isFinite(marksRaw) && marksRaw > 0 ? Math.min(200, marksRaw) : curr.marks;
      const removeAttachment = String(form.get('removeAttachment') || '') === 'true';
      const fileEntry = form.get('file');

      let nextPath = curr.attachmentPathname ?? null;
      let nextName = curr.attachmentName ?? null;
      let nextSize = curr.attachmentSize ?? null;
      let nextType = curr.attachmentType ?? null;
      let oldPathToDelete: string | null = null;

      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        const validation = validateUploadFile(fileEntry);
        if (!validation.ok) {
          return NextResponse.json({ error: validation.error }, { status: 400 });
        }
        if (!isBlobConfigured()) {
          return NextResponse.json({ error: 'Blob storage is not configured.' }, { status: 503 });
        }
        const uploaded = await uploadPrivateBlob('questions', fileEntry, validation.safeName);
        oldPathToDelete = curr.attachmentPathname ?? null;
        nextPath = uploaded.pathname;
        nextName = validation.safeName;
        nextSize = uploaded.size;
        nextType = uploaded.contentType;
      } else if (removeAttachment && curr.attachmentPathname) {
        oldPathToDelete = curr.attachmentPathname;
        nextPath = null;
        nextName = null;
        nextSize = null;
        nextType = null;
      }

      const updated = await sql`
        UPDATE ncit_question_bank
        SET
          prompt = ${prompt},
          marks = ${marks},
          attachment_pathname = ${nextPath},
          attachment_name = ${nextName},
          attachment_size = ${nextSize},
          attachment_type = ${nextType},
          updated_at = ${now}
        WHERE id = ${questionId}
        RETURNING *
      `;
      if (oldPathToDelete) await deletePrivateBlob(oldPathToDelete);
      return NextResponse.json({ question: mapBankQuestion(updated[0]) });
    }

    const body = await req.json();
    const prompt = body.prompt !== undefined ? String(body.prompt).trim().slice(0, 3000) || curr.prompt : curr.prompt;
    const marks = body.marks !== undefined ? Math.max(1, Math.min(200, Number(body.marks) || curr.marks)) : curr.marks;

    if (curr.type === 'MCQ') {
      const options = Array.isArray(body.options)
        ? body.options
            .slice(0, 6)
            .map((o: { id?: string; text?: string }, i: number) => {
              const text = String(o?.text || '').trim().slice(0, 500);
              if (!text) return null;
              return { id: o?.id ? String(o.id) : String.fromCharCode(97 + i), text };
            })
            .filter((o: { id: string; text: string } | null): o is { id: string; text: string } => Boolean(o))
        : curr.options || [];

      if (options.length < 2) {
        return NextResponse.json({ error: 'MCQ requires at least 2 options.' }, { status: 400 });
      }
      const reqCorrect = String(body.correctOptionId ?? curr.correctOptionId ?? '');
      const correctOptionId = options.some((o: { id: string }) => o.id === reqCorrect)
        ? reqCorrect
        : options[0].id;

      const updated = await sql`
        UPDATE ncit_question_bank
        SET prompt = ${prompt}, marks = ${marks}, options = ${JSON.stringify(options)}::jsonb,
            correct_option_id = ${correctOptionId}, updated_at = ${now}
        WHERE id = ${questionId}
        RETURNING *
      `;
      return NextResponse.json({ question: mapBankQuestion(updated[0]) });
    }

    const updated = await sql`
      UPDATE ncit_question_bank
      SET prompt = ${prompt}, marks = ${marks}, updated_at = ${now}
      WHERE id = ${questionId}
      RETURNING *
    `;
    return NextResponse.json({ question: mapBankQuestion(updated[0]) });
  } catch {
    return NextResponse.json({ error: 'Unable to update question.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ questionId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { questionId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const existing = await sql`
    SELECT q.created_by, s.created_by AS subject_created_by, c.created_by AS course_created_by
    FROM ncit_question_bank q
    INNER JOIN ncit_subjects s ON s.id = q.subject_id
    INNER JOIN ncit_courses c ON c.id = s.course_id
    WHERE q.id = ${questionId}
  `;
  if (existing.length === 0) {
    return NextResponse.json({ error: 'Question not found' }, { status: 404 });
  }
  if (
    user.role !== 'admin' &&
    String(existing[0].created_by || '') !== user.id &&
    String(existing[0].subject_created_by || '') !== user.id &&
    String(existing[0].course_created_by || '') !== user.id
  ) {
    return NextResponse.json(
      { error: 'Forbidden — You can only delete questions you own.' },
      { status: 403 }
    );
  }

  const deleted = await sql`
    DELETE FROM ncit_question_bank WHERE id = ${questionId} RETURNING attachment_pathname
  `;
  if (deleted.length === 0) {
    return NextResponse.json({ error: 'Question not found' }, { status: 404 });
  }

  if (deleted[0].attachment_pathname) {
    await deletePrivateBlob(String(deleted[0].attachment_pathname));
  }

  return NextResponse.json({ ok: true });
}
