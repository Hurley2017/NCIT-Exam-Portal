import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/store';
import { attachSessionCookie, toSafeUser, verifyPassword } from '@/lib/auth';
import {
  checkRateLimit,
  getClientIp,
  isValidStudentId,
  isValidTeacherLoginId,
} from '@/lib/security';
import type { Role } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`login:${ip}`, 20, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Please retry in ${limit.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
      );
    }

    const body = await req.json();
    const roleHint: Role | undefined =
      body.role === 'admin'
        ? 'admin'
        : body.role === 'teacher'
        ? 'teacher'
        : body.role === 'student'
        ? 'student'
        : undefined;

    const rawIdentifier = String(
      body.identifier ?? body.loginId ?? body.studentId ?? body.email ?? ''
    ).trim();
    const password = String(body.password || '');

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        {
          error:
            roleHint === 'student'
              ? 'Please enter your Student ID and password.'
              : 'Please enter your Login ID/email and password.',
        },
        { status: 400 }
      );
    }

    if (password.length > 128) {
      return NextResponse.json(
        { error: 'Invalid credentials.' },
        { status: 401 }
      );
    }

    if (roleHint === 'student' && !isValidStudentId(rawIdentifier)) {
      return NextResponse.json(
        { error: 'Invalid Student ID format. Expected format like NCIT100001.' },
        { status: 400 }
      );
    }

    if ((roleHint === 'teacher' || roleHint === 'admin') && !isValidTeacherLoginId(rawIdentifier)) {
      return NextResponse.json(
        { error: 'Please enter a valid Login ID or email address.' },
        { status: 400 }
      );
    }

    const normalizedUpper = rawIdentifier.toUpperCase();
    const normalizedLower = rawIdentifier.toLowerCase();

    const store = await getStore();
    const user = store.users.find(
      (u) =>
        u.loginId.toUpperCase() === normalizedUpper ||
        (u.studentId && u.studentId.toUpperCase() === normalizedUpper) ||
        (u.email && u.email.toLowerCase() === normalizedLower)
    );

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        {
          error:
            roleHint === 'student'
              ? 'Invalid Student ID or password.'
              : 'Invalid credentials.',
        },
        { status: 401 }
      );
    }

    if (roleHint && user.role !== roleHint) {
      return NextResponse.json(
        {
          error: `This account is registered as a ${user.role}. Please switch to the ${user.role} tab.`,
        },
        { status: 403 }
      );
    }

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://') ||
      Boolean(process.env.VERCEL);

    const res = NextResponse.json({ user: toSafeUser(user) });
    attachSessionCookie(res, user, isHttps);
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Unable to process login request.' },
      { status: 500 }
    );
  }
}
