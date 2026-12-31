import crypto from 'crypto';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import type { Role, SafeUser, User } from './types';
import { getStore } from './store';

const SESSION_COOKIE = 'ncit_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const globalAuth = globalThis as unknown as {
  __ncitFallbackSecret?: string;
};

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.NODE_ENV === 'production') {
    // Deterministic fallback derived from stable env or per-process secret if SESSION_SECRET wasn't set
    const seed =
      process.env.VERCEL_URL ||
      process.env.VERCEL_PROJECT_ID ||
      'ncit-exam-portal-local-prod-fallback';
    return crypto.createHash('sha256').update(`ncit-session:${seed}`).digest('hex');
  }
  if (!globalAuth.__ncitFallbackSecret) {
    globalAuth.__ncitFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalAuth.__ncitFallbackSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface SessionPayload {
  userId: string;
  role: Role;
  exp: number;
}

function signPayload(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(data)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!payload.userId || !payload.role || !payload.exp) return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function toSafeUser(user: User): SafeUser {
  const { passwordHash: _ignored, ...safe } = user;
  void _ignored;
  return safe;
}

export function attachSessionCookie(
  res: NextResponse,
  user: Pick<User, 'id' | 'role'>,
  isSecure = Boolean(process.env.VERCEL)
): void {
  const token = signPayload({
    userId: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecure,
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(
  res: NextResponse,
  isSecure = Boolean(process.env.VERCEL)
): void {
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecure,
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function getSessionUser(): Promise<SafeUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const store = await getStore();
  const user = store.users.find((u) => u.id === payload.userId);
  if (!user) return null;
  return toSafeUser(user);
}
