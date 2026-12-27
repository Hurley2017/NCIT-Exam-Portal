import { NextRequest, NextResponse } from 'next/server';
import { updateStore } from '@/lib/store';
import { attachSessionCookie, hashPassword, toSafeUser } from '@/lib/auth';
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  isValidStudentId,
  isValidTeacherLoginId,
} from '@/lib/security';
import { generateId } from '@/lib/utils';
import type { Role, User } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`register:${ip}`, 10, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many registration requests. Please retry in ${limit.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
      );
    }

    const body = await req.json();
    const role: Role = body.role === 'teacher' ? 'teacher' : 'student';
    const name = String(body.name || '').trim().slice(0, 100);
    const password = String(body.password || '');
    const department = body.department
      ? String(body.department).trim().slice(0, 80)
      : undefined;
    const rawEmail = body.email ? String(body.email).trim().toLowerCase() : '';
    const rawLoginId = String(body.loginId ?? body.studentId ?? '').trim().toUpperCase();

    if (!name || !password) {
      return NextResponse.json(
        { error: 'Full name and password are required.' },
        { status: 400 }
      );
    }

    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: 'Password must be between 6 and 128 characters.' },
        { status: 400 }
      );
    }

    if (role === 'student') {
      if (!isValidStudentId(rawLoginId)) {
        return NextResponse.json(
          { error: 'Student ID must follow the format NCITXXXXXX (e.g. NCIT100001).' },
          { status: 400 }
        );
      }
      if (rawEmail && !isValidEmail(rawEmail)) {
        return NextResponse.json(
          { error: 'Please enter a valid email address or leave it blank.' },
          { status: 400 }
        );
      }
    } else {
      if (!rawLoginId && !rawEmail) {
        return NextResponse.json(
          { error: 'Please provide a Teacher ID or email address.' },
          { status: 400 }
        );
      }
      if (rawLoginId && !isValidTeacherLoginId(rawLoginId)) {
        return NextResponse.json(
          { error: 'Teacher ID must be 3–32 letters, numbers, underscores, or hyphens.' },
          { status: 400 }
        );
      }
      if (rawEmail && !isValidEmail(rawEmail)) {
        return NextResponse.json(
          { error: 'Please enter a valid email address.' },
          { status: 400 }
        );
      }
    }

    const finalLoginId = rawLoginId || rawEmail.toUpperCase();

    const result = await updateStore((store) => {
      const idTaken = store.users.some(
        (u) =>
          u.loginId.toUpperCase() === finalLoginId.toUpperCase() ||
          (u.studentId && u.studentId.toUpperCase() === finalLoginId.toUpperCase())
      );
      if (idTaken) {
        return {
          error:
            role === 'student'
              ? `Student ID ${finalLoginId} is already registered.`
              : `Teacher ID ${finalLoginId} is already registered.`,
        } as const;
      }

      if (rawEmail) {
        const emailTaken = store.users.some(
          (u) => u.email && u.email.toLowerCase() === rawEmail
        );
        if (emailTaken) {
          return { error: 'An account with this email already exists.' } as const;
        }
      }

      const newUser: User = {
        id: generateId('usr'),
        loginId: finalLoginId,
        name,
        email: rawEmail || undefined,
        role,
        studentId: role === 'student' ? finalLoginId : undefined,
        department,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      store.users.push(newUser);
      return { user: newUser } as const;
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://') ||
      Boolean(process.env.VERCEL);

    const res = NextResponse.json(
      { user: toSafeUser(result.user) },
      { status: 201 }
    );
    attachSessionCookie(res, result.user, isHttps);
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Unable to create account.' },
      { status: 500 }
    );
  }
}
