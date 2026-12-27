import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' ||
    req.url.startsWith('https://') ||
    Boolean(process.env.VERCEL);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res, isHttps);
  return res;
}
