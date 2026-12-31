interface Bucket {
  count: number;
  resetAt: number;
}

const globalRate = globalThis as unknown as {
  __ncitRateBuckets?: Map<string, Bucket>;
};

function getBuckets(): Map<string, Bucket> {
  if (!globalRate.__ncitRateBuckets) {
    globalRate.__ncitRateBuckets = new Map();
  }
  return globalRate.__ncitRateBuckets;
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return headers.get('x-real-ip') || 'unknown';
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const buckets = getBuckets();

  if (buckets.size > 1000) {
    for (const [k, v] of buckets.entries()) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }

  const current = buckets.get(key);
  if (!current || now > current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (current.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

/**
 * Validates Student Registration Number (3-32 chars: letters, digits, hyphen, underscore, or slash).
 * Supports formats like NCIT100001, NCIT-2026-001, NCIT/2026/001, or numeric roll/reg numbers.
 */
export function isValidStudentId(id: string): boolean {
  return /^[A-Z0-9][A-Z0-9/_-]{2,31}$/.test(id.trim().toUpperCase());
}

/**
 * Validates teacher login ID (e.g. NCIT-T001) or email address.
 */
export function isValidTeacherLoginId(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes('@')) return isValidEmail(trimmed.toLowerCase());
  return /^[A-Z0-9_-]{3,32}$/i.test(trimmed);
}

export function isValidExamCode(code: string): boolean {
  return /^[A-Z0-9-]{3,24}$/.test(code);
}
