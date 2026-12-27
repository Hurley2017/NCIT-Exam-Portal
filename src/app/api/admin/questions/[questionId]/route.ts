import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapBankQuestion } from '@/lib/ems-db';
import { deletePrivateBlob } from '@/lib/storage';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ questionId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { questionId } = await context.params;
  try {
    const body = await req.json();
    await ensureEmsSchema();
    const sql = getEmsSql();

    const rows = await sql`SELECT * FROM ncit_question_bank WHERE id = ${questionId}`;
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    }
    const curr = mapBankQuestion(rows[0]);
    const prompt = body.prompt !== undefined ? String(body.prompt).trim().slice(0, 3000) || curr.prompt : curr.prompt;
    const marks = body.marks !== undefined ? Math.max(1, Math.min(200, Number(body.marks) || curr.marks)) : curr.marks;
    const now = new Date().toISOString();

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
  if (user.role !== 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { questionId } = await context.params;
  await ensureEmsSchema();
  const sql = getEmsSql();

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
