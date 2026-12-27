import { put, del, get } from '@vercel/blob';
import path from 'path';
import crypto from 'crypto';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function validateUploadFile(file: File): { ok: true; safeName: string; ext: string } | { ok: false; error: string } {
  if (!file || file.size === 0) {
    return { ok: false, error: 'Please select a non-empty file to upload.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `File exceeds the maximum allowed size of 10 MB (got ${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }
  const originalName = path.basename(file.name || 'upload');
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Unsupported file type. Allowed formats: PDF, DOC, DOCX, XLS, XLSX, JPG, PNG, WEBP.',
    };
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    // Allow generic octet-stream when extension is explicitly allowed (some browsers report this for .docx/.xlsx)
    if (file.type !== 'application/octet-stream') {
      return {
        ok: false,
        error: `Unsupported MIME type (${file.type}). Allowed: PDF, Word, Excel, Images.`,
      };
    }
  }
  const stem = originalName
    .slice(0, originalName.length - ext.length)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 60) || 'file';

  return { ok: true, safeName: `${stem}${ext}`, ext };
}

export function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export async function uploadPrivateBlob(
  folder: 'questions' | 'submissions',
  file: File,
  safeName: string
): Promise<{ pathname: string; contentType: string; size: number }> {
  const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${safeName}`;
  const blobPath = `ems/${folder}/${unique}`;
  const contentType = file.type || 'application/octet-stream';

  const result = await put(blobPath, file, {
    access: 'private',
    contentType,
    addRandomSuffix: false,
  });

  return {
    pathname: result.pathname,
    contentType,
    size: file.size,
  };
}

export async function getPrivateBlobStream(pathname: string) {
  return get(pathname, { access: 'private' });
}

export async function deletePrivateBlob(pathname?: string | null): Promise<void> {
  if (!pathname) return;
  try {
    await del(pathname);
  } catch (err) {
    console.warn('Failed to delete blob:', pathname, err);
  }
}
