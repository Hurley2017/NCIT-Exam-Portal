import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword, verifyPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql } from '@/lib/ems-db';

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Current password and new password are required.' },
        { status: 400 }
      );
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return NextResponse.json(
        { error: 'New password must be between 6 and 128 characters.' },
        { status: 400 }
      );
    }
    if (newPassword === currentPassword) {
      return NextResponse.json(
        { error: 'Please choose a new password different from your current password.' },
        { status: 400 }
      );
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const rows = await sql`SELECT password_hash FROM ncit_users WHERE id = ${user.id}`;
    if (rows.length === 0 || !verifyPassword(currentPassword, String(rows[0].password_hash))) {
      return NextResponse.json(
        { error: 'Current password is incorrect.' },
        { status: 401 }
      );
    }

    await sql`
      UPDATE ncit_users
      SET password_hash = ${hashPassword(newPassword)}, must_change_password = FALSE
      WHERE id = ${user.id}
    `;

    return NextResponse.json({ ok: true, message: 'Password updated successfully.' });
  } catch {
    return NextResponse.json({ error: 'Unable to update password.' }, { status: 500 });
  }
}
