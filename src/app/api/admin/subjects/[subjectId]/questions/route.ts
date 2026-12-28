import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapBankQuestion, newId } from '@/lib/ems-db';
import { isBlobConfigured, uploadPrivateBlob, validateUploadFile } from '@/lib/storage';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ subjectId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher' && user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { subjectId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

  const subCheck = await sql`
    SELECT s.id, s.created_by, c.created_by AS course_created_by
    FROM ncit_subjects s
    INNER JOIN ncit_courses c ON c.id = s.course_id
    WHERE s.id = ${subjectId}
  `;
  if (subCheck.length === 0) {
    return NextResponse.json({ error: 'Subject not found' }, { status: 404 });
  }
  if (
    user.role !== 'admin' &&
    String(subCheck[0].created_by || '') !== user.id &&
    String(subCheck[0].course_created_by || '') !== user.id
  ) {
    return NextResponse.json(
      { error: 'Forbidden — You can only add questions to your own courses/subjects.' },
      { status: 403 }
    );
  }

  try {
    const contentType = req.headers.get('content-type') || '';

    // Multipart FormData => Practical / Assignment with optional file attachment
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const prompt = String(form.get('prompt') || '').trim().slice(0, 3000);
      const marks = Math.max(1, Math.min(200, Number(form.get('marks')) || 25));
      const fileEntry = form.get('file');

      if (!prompt) {
        return NextResponse.json(
          { error: 'Practical question / assignment instructions are required.' },
          { status: 400 }
        );
      }

      let attachmentPathname: string | null = null;
      let attachmentName: string | null = null;
      let attachmentSize: number | null = null;
      let attachmentType: string | null = null;

      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        const validation = validateUploadFile(fileEntry);
        if (!validation.ok) {
          return NextResponse.json({ error: validation.error }, { status: 400 });
        }
        if (!isBlobConfigured()) {
          return NextResponse.json(
            { error: 'File storage (Vercel Blob) is not configured.' },
            { status: 503 }
          );
        }
        const uploaded = await uploadPrivateBlob('questions', fileEntry, validation.safeName);
        attachmentPathname = uploaded.pathname;
        attachmentName = validation.safeName;
        attachmentSize = uploaded.size;
        attachmentType = uploaded.contentType;
      }

      const id = newId('bq_p');
      const now = new Date().toISOString();
      const inserted = await sql`
        INSERT INTO ncit_question_bank (
          id, subject_id, type, prompt, marks, options, correct_option_id,
          attachment_pathname, attachment_name, attachment_size, attachment_type,
          created_by, created_at, updated_at
        )
        VALUES (
          ${id}, ${subjectId}, 'PRACTICAL', ${prompt}, ${marks}, NULL, NULL,
          ${attachmentPathname}, ${attachmentName}, ${attachmentSize}, ${attachmentType},
          ${user.id}, ${now}, ${now}
        )
        RETURNING *
      `;
      return NextResponse.json({ question: { ...mapBankQuestion(inserted[0]), canEdit: true } }, { status: 201 });
    }

    // JSON => MCQ question (or text-only Practical)
    const body = await req.json();
    const type = body.type === 'PRACTICAL' ? 'PRACTICAL' : 'MCQ';
    const prompt = String(body.prompt || '').trim().slice(0, 3000);
    const marks = Math.max(1, Math.min(200, Number(body.marks) || 1));

    if (!prompt) {
      return NextResponse.json({ error: 'Question prompt is required.' }, { status: 400 });
    }

    const id = newId(type === 'MCQ' ? 'bq_m' : 'bq_p');
    const now = new Date().toISOString();

    if (type === 'MCQ') {
      const rawOpts = Array.isArray(body.options) ? body.options.slice(0, 6) : [];
      const options = rawOpts
        .map((o: { id?: string; text?: string }, i: number) => {
          const text = String(o?.text || '').trim().slice(0, 500);
          if (!text) return null;
          return { id: o?.id ? String(o.id) : String.fromCharCode(97 + i), text };
        })
        .filter((o: { id: string; text: string } | null): o is { id: string; text: string } => Boolean(o));

      if (options.length < 2) {
        return NextResponse.json(
          { error: 'Please provide at least 2 answer options for an MCQ.' },
          { status: 400 }
        );
      }

      const requestedCorrect = String(body.correctOptionId || '');
      const correctOptionId = options.some((o: { id: string }) => o.id === requestedCorrect)
        ? requestedCorrect
        : options[0].id;

      const inserted = await sql`
        INSERT INTO ncit_question_bank (
          id, subject_id, type, prompt, marks, options, correct_option_id, created_by, created_at, updated_at
        )
        VALUES (
          ${id}, ${subjectId}, 'MCQ', ${prompt}, ${marks},
          ${JSON.stringify(options)}::jsonb, ${correctOptionId}, ${user.id}, ${now}, ${now}
        )
        RETURNING *
      `;
      return NextResponse.json({ question: { ...mapBankQuestion(inserted[0]), canEdit: true } }, { status: 201 });
    }

    const inserted = await sql`
      INSERT INTO ncit_question_bank (
        id, subject_id, type, prompt, marks, options, correct_option_id, created_by, created_at, updated_at
      )
      VALUES (
        ${id}, ${subjectId}, 'PRACTICAL', ${prompt}, ${marks}, NULL, NULL, ${user.id}, ${now}, ${now}
      )
      RETURNING *
    `;
    return NextResponse.json({ question: { ...mapBankQuestion(inserted[0]), canEdit: true } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to save question.' }, { status: 500 });
  }
}
