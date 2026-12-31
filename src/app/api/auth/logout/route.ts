import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' ||
    req.url.startsWith('https://') ||
    Boolean(process.env.VERCEL);

  const res = NextResponse.json(
    { ok: true },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        Pragma: 'no-cache',
      },
    }
  );
  clearSessionCookie(res, isHttps);
  return res;
}
