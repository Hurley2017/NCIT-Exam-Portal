import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { updateStore } from '@/lib/store';
import { isValidStudentId } from '@/lib/security';
import { generateId } from '@/lib/utils';
import type { User } from '@/lib/types';

/**
 * Bulk student registration endpoint (teacher-only).
 * Accepts `{ students: [{ studentId, password, name?, department? }] }`.
 * Ready for Excel import once the client provides the roster spreadsheet.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden — Only Admin can bulk register students.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const rows = Array.isArray(body.students) ? body.students : [];
    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'No student records provided.' },
        { status: 400 }
      );
    }
    if (rows.length > 500) {
      return NextResponse.json(
        { error: 'Maximum 500 students per batch import.' },
        { status: 400 }
      );
    }

    const summary = await updateStore((store) => {
      let created = 0;
      let updated = 0;
      const skipped: Array<{ row: number; studentId: string; reason: string }> = [];

      rows.forEach((row: Record<string, unknown>, idx: number) => {
        const studentId = String(row?.studentId ?? '').trim().toUpperCase();
        const password = String(row?.password ?? '');
        const name = String(row?.name ?? studentId).trim().slice(0, 100);
        const department = row?.department
          ? String(row.department).trim().slice(0, 80)
          : undefined;

        if (!isValidStudentId(studentId)) {
          skipped.push({ row: idx + 1, studentId, reason: 'Invalid Student ID format' });
          return;
        }
        if (password.length < 4 || password.length > 128) {
          skipped.push({ row: idx + 1, studentId, reason: 'Invalid password length' });
          return;
        }

        const existingIdx = store.users.findIndex(
          (u) =>
            u.loginId.toUpperCase() === studentId ||
            (u.studentId && u.studentId.toUpperCase() === studentId)
        );

        if (existingIdx !== -1) {
          if (body.updateExisting) {
            store.users[existingIdx] = {
              ...store.users[existingIdx],
              passwordHash: hashPassword(password),
              name: row?.name ? name : store.users[existingIdx].name,
              department: department ?? store.users[existingIdx].department,
            };
            updated++;
          } else {
            skipped.push({ row: idx + 1, studentId, reason: 'Already registered' });
          }
          return;
        }

        const newUser: User = {
          id: generateId('usr'),
          loginId: studentId,
          studentId,
          name,
          role: 'student',
          department,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString(),
        };
        store.users.push(newUser);
        created++;
      });

      return { created, updated, skipped };
    });

    return NextResponse.json(summary);
  } catch {
    return NextResponse.json(
      { error: 'Unable to process bulk student import.' },
      { status: 500 }
    );
  }
}
