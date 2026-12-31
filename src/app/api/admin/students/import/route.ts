import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, newId } from '@/lib/ems-db';
import { isValidStudentId } from '@/lib/security';

const MAX_SHEET_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ROWS = 2000;

function pickField(row: Record<string, unknown>, keys: string[]): string {
  for (const [k, v] of Object.entries(row)) {
    const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (keys.includes(clean)) {
      return String(v ?? '').trim();
    }
  }
  return '';
}

function splitCourseTokens(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;|\r\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Forbidden — Only Admin can bulk import students.' },
      { status: 403 }
    );
  }

  try {
    const form = await req.formData();
    const fileEntry = form.get('file');

    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      return NextResponse.json(
        { error: 'Please upload an Excel (.xlsx/.xls) or CSV file.' },
        { status: 400 }
      );
    }
    if (fileEntry.size > MAX_SHEET_BYTES) {
      return NextResponse.json({ error: 'Spreadsheet exceeds 5 MB limit.' }, { status: 400 });
    }

    const buf = Buffer.from(await fileEntry.arrayBuffer());
    const workbook = XLSX.read(buf, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      return NextResponse.json({ error: 'Spreadsheet appears empty.' }, { status: 400 });
    }

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
      defval: '',
    });
    if (rows.length === 0) {
      return NextResponse.json({ error: 'No student rows found in sheet.' }, { status: 400 });
    }
    if (rows.length > MAX_ROWS) {
      return NextResponse.json(
        { error: `Maximum ${MAX_ROWS} rows per upload.` },
        { status: 400 }
      );
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const courses = await sql`SELECT id, code, name FROM ncit_courses`;
    const courseById = new Set(courses.map((c) => String(c.id)));
    const courseByCode = new Map(
      courses.map((c) => [String(c.code).trim().toUpperCase(), String(c.id)])
    );
    const courseByName = new Map(
      courses.map((c) => [String(c.name).trim().toLowerCase(), String(c.id)])
    );

    const resolveCourseId = (token: string): string | null => {
      if (courseById.has(token)) return token;
      const byCode = courseByCode.get(token.toUpperCase());
      if (byCode) return byCode;
      const byName = courseByName.get(token.toLowerCase());
      if (byName) return byName;
      return null;
    };

    // Group rows by Registration Number so BOTH multiple rows AND comma-separated values merge cleanly
    const grouped = new Map<
      string,
      { name: string; courseIds: Set<string> }
    >();
    const skipped: Array<{ row: number; registrationNumber: string; reason: string }> = [];
    const unknownCourseSet = new Set<string>();
    const unmatchedByStudent: Array<{ registrationNumber: string; course: string }> = [];
    const unmatchedKeys = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const regNo = pickField(r, [
        'registrationnumber',
        'registrationno',
        'regnumber',
        'regno',
        'registration',
        'enrollmentnumber',
        'enrollmentno',
        'enrollment',
        'studentid',
        'loginid',
        'id',
      ]).toUpperCase();
      const rawName = pickField(r, ['fullname', 'studentname', 'name']);
      const coursesRaw = pickField(r, [
        'courses',
        'course',
        'coursecodes',
        'coursecode',
        'courseids',
        'courseid',
      ]);

      if (!isValidStudentId(regNo)) {
        skipped.push({
          row: i + 2,
          registrationNumber: regNo,
          reason: 'Missing or invalid Registration Number',
        });
        continue;
      }

      let entry = grouped.get(regNo);
      if (!entry) {
        entry = {
          name: (rawName || regNo).slice(0, 100),
          courseIds: new Set<string>(),
        };
        grouped.set(regNo, entry);
      } else if (rawName && entry.name === regNo) {
        entry.name = rawName.slice(0, 100);
      }

      for (const token of splitCourseTokens(coursesRaw)) {
        const matched = resolveCourseId(token);
        if (matched) {
          entry.courseIds.add(matched);
        } else {
          unknownCourseSet.add(token);
          const uKey = `${regNo}::${token.toLowerCase()}`;
          if (!unmatchedKeys.has(uKey)) {
            unmatchedKeys.add(uKey);
            unmatchedByStudent.push({ registrationNumber: regNo, course: token });
          }
        }
      }
    }

    let created = 0;
    let updated = 0;
    let enrollmentsAdded = 0;
    const now = new Date().toISOString();

    for (const [regNo, entry] of grouped.entries()) {
      const existing = await sql`
        SELECT id, name FROM ncit_users
        WHERE UPPER(login_id) = ${regNo} OR UPPER(student_id) = ${regNo}
      `;

      let studentDbId: string;
      if (existing.length > 0) {
        studentDbId = String(existing[0].id);
        await sql`
          UPDATE ncit_users
          SET name = ${entry.name !== regNo ? entry.name : existing[0].name ?? entry.name},
              must_change_password = FALSE
          WHERE id = ${studentDbId}
        `;
        updated++;
      } else {
        studentDbId = newId('usr');
        const randomHash = hashPassword(crypto.randomBytes(32).toString('hex'));
        await sql`
          INSERT INTO ncit_users (
            id, login_id, email, name, role, student_id, department,
            mobile, address, franchise_name, must_change_password, password_hash, created_at
          )
          VALUES (
            ${studentDbId}, ${regNo}, NULL, ${entry.name}, 'student', ${regNo}, NULL,
            NULL, NULL, NULL, FALSE, ${randomHash}, ${now}
          )
        `;
        created++;
      }

      for (const cid of entry.courseIds) {
        const res = await sql`
          INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
          VALUES (${newId('enr')}, ${studentDbId}, ${cid}, ${now})
          ON CONFLICT DO NOTHING
          RETURNING id
        `;
        if (res.length > 0) {
          enrollmentsAdded++;
        }
      }
    }

    return NextResponse.json({
      created,
      updated,
      enrollmentsAdded,
      unknownCourses: Array.from(unknownCourseSet),
      unmatchedByStudent,
      skipped,
      rowsProcessed: rows.length,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to parse spreadsheet.' }, { status: 500 });
  }
}
