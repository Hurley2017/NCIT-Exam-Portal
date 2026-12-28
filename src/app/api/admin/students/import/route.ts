import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getSessionUser, hashPassword } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, newId } from '@/lib/ems-db';
import { isValidStudentId } from '@/lib/security';

const MAX_SHEET_BYTES = 5 * 1024 * 1024; // 5 MB

function pickField(row: Record<string, unknown>, keys: string[]): string {
  for (const [k, v] of Object.entries(row)) {
    const clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (keys.includes(clean)) {
      return String(v ?? '').trim();
    }
  }
  return '';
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
    const defaultCourseId = String(form.get('defaultCourseId') || '').trim();

    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      return NextResponse.json({ error: 'Please upload an Excel (.xlsx/.xls) or CSV file.' }, { status: 400 });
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
    if (rows.length > 500) {
      return NextResponse.json({ error: 'Maximum 500 students per upload.' }, { status: 400 });
    }

    await ensureEmsSchema();
    const sql = getEmsSql();

    const courses = await sql`SELECT id, code FROM ncit_courses`;
    const courseByCode = new Map(courses.map((c) => [String(c.code).toUpperCase(), String(c.id)]));

    let created = 0;
    let updated = 0;
    const skipped: Array<{ row: number; enrollmentNumber: string; reason: string }> = [];
    const now = new Date().toISOString();

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const enrollmentNumber = pickField(r, [
        'enrollmentnumber',
        'enrollmentno',
        'enrollment',
        'studentid',
        'loginid',
        'id',
      ]).toUpperCase();
      const mobile = pickField(r, ['mobilenumber', 'mobileno', 'mobile', 'phone', 'password']).replace(/\s+/g, '');
      const name = (pickField(r, ['fullname', 'studentname', 'name']) || enrollmentNumber).slice(0, 100);
      const department = pickField(r, ['department', 'dept']) || null;
      const franchiseName = pickField(r, ['franchise', 'franchisename', 'center', 'branch']) || null;
      const courseCodesRaw = pickField(r, ['coursecodes', 'coursecode', 'courses', 'course']);

      if (!isValidStudentId(enrollmentNumber)) {
        skipped.push({ row: i + 2, enrollmentNumber, reason: 'Invalid Enrollment Number (expected NCITXXXXXX)' });
        continue;
      }
      if (!mobile || mobile.length < 6) {
        skipped.push({ row: i + 2, enrollmentNumber, reason: 'Missing or invalid Mobile Number' });
        continue;
      }

      const existing = await sql`
        SELECT id FROM ncit_users WHERE UPPER(login_id) = ${enrollmentNumber} OR UPPER(student_id) = ${enrollmentNumber}
      `;

      let studentDbId: string;
      if (existing.length > 0) {
        studentDbId = String(existing[0].id);
        await sql`
          UPDATE ncit_users
          SET name = ${name}, mobile = ${mobile}, department = COALESCE(${department}, department),
              franchise_name = COALESCE(${franchiseName}, franchise_name)
          WHERE id = ${studentDbId}
        `;
        updated++;
      } else {
        studentDbId = newId('usr');
        await sql`
          INSERT INTO ncit_users (
            id, login_id, email, name, role, student_id, department,
            mobile, franchise_name, must_change_password, password_hash, created_at
          )
          VALUES (
            ${studentDbId}, ${enrollmentNumber}, NULL, ${name}, 'student', ${enrollmentNumber}, ${department},
            ${mobile}, ${franchiseName}, TRUE, ${hashPassword(mobile)}, ${now}
          )
        `;
        created++;
      }

      const targetCourseIds = new Set<string>();
      if (defaultCourseId) targetCourseIds.add(defaultCourseId);
      if (courseCodesRaw) {
        courseCodesRaw
          .split(/[,;|]/)
          .map((c) => c.trim().toUpperCase())
          .forEach((c) => {
            const matched = courseByCode.get(c);
            if (matched) targetCourseIds.add(matched);
          });
      }

      for (const cid of targetCourseIds) {
        await sql`
          INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
          VALUES (${newId('enr')}, ${studentDbId}, ${cid}, ${now})
          ON CONFLICT DO NOTHING
        `;
      }
    }

    return NextResponse.json({ created, updated, skipped });
  } catch {
    return NextResponse.json({ error: 'Unable to parse spreadsheet.' }, { status: 500 });
  }
}
