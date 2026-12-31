import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/store';
import { attachSessionCookie, toSafeUser } from '@/lib/auth';
import { checkRateLimit, getClientIp, isValidStudentId } from '@/lib/security';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const limit = checkRateLimit(`student-enter:${ip}`, 30, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Please retry in ${limit.retryAfterSec}s.` },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
      );
    }

    const body = await req.json();
    const rawReg = String(
      body.registrationNumber ?? body.enrollmentNumber ?? body.studentId ?? body.loginId ?? ''
    )
      .trim()
      .toUpperCase();

    if (!rawReg) {
      return NextResponse.json(
        { error: 'Please enter your Registration Number.' },
        { status: 400 }
      );
    }

    if (!isValidStudentId(rawReg)) {
      return NextResponse.json(
        { error: 'Please enter a valid Registration Number (e.g. NCIT100001).' },
        { status: 400 }
      );
    }

    const store = await getStore();
    const user = store.users.find(
      (u) =>
        u.role === 'student' &&
        (u.loginId.toUpperCase() === rawReg ||
          (u.studentId && u.studentId.toUpperCase() === rawReg))
    );

    if (!user) {
      return NextResponse.json(
        {
          error:
            'Registration Number not found. Please check your Registration Number or contact the institute administrator.',
        },
        { status: 404 }
      );
    }

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://') ||
      Boolean(process.env.VERCEL);

    const res = NextResponse.json(
      { user: toSafeUser(user) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    attachSessionCookie(res, user, isHttps);
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Unable to enter exam portal right now. Please try again.' },
      { status: 500 }
    );
  }
}
