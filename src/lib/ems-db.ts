import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import crypto from 'crypto';
import type {
  BankQuestion,
  Course,
  PracticalSubmission,
  Subject,
  TheoryAnswer,
  TheoryAttempt,
} from './ems-types';
import type { McqOption, SafeUser } from './types';
import { getStore } from './store';

function getDatabaseUrl(): string {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

const g = globalThis as unknown as {
  __ncitEmsSql?: NeonQueryFunction<false, false>;
  __ncitEmsInit?: Promise<void>;
};

export function getEmsSql(): NeonQueryFunction<false, false> {
  if (!g.__ncitEmsSql) {
    g.__ncitEmsSql = neon(getDatabaseUrl());
  }
  return g.__ncitEmsSql;
}

function toIso(v: unknown): string {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function toDateStr(v: unknown): string | undefined {
  if (!v) return undefined;
  if (v instanceof Date) {
    return v.toISOString().slice(0, 10);
  }
  return String(v).slice(0, 10);
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export async function ensureEmsSchema(): Promise<void> {
  if (!getDatabaseUrl()) return;
  // Ensure base ncit_users table exists first
  await getStore();

  if (!g.__ncitEmsInit) {
    g.__ncitEmsInit = (async () => {
      const sql = getEmsSql();

      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS mobile TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS address TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS franchise_name TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE`;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_courses (
          id TEXT PRIMARY KEY,
          code TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          exam_date DATE,
          start_time TEXT,
          duration_minutes INT NOT NULL DEFAULT 60,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_by TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_subjects (
          id TEXT PRIMARY KEY,
          course_id TEXT NOT NULL REFERENCES ncit_courses(id) ON DELETE CASCADE,
          code TEXT NOT NULL,
          name TEXT NOT NULL,
          total_marks DOUBLE PRECISION NOT NULL DEFAULT 100,
          passing_marks DOUBLE PRECISION NOT NULL DEFAULT 40,
          override_exam_date DATE,
          override_start_time TEXT,
          override_duration_minutes INT,
          practical_max_marks DOUBLE PRECISION NOT NULL DEFAULT 25,
          practical_instructions TEXT,
          created_at TIMESTAMPTZ NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL,
          UNIQUE (course_id, code)
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_enrollments (
          id TEXT PRIMARY KEY,
          student_id TEXT NOT NULL REFERENCES ncit_users(id) ON DELETE CASCADE,
          course_id TEXT NOT NULL REFERENCES ncit_courses(id) ON DELETE CASCADE,
          enrolled_at TIMESTAMPTZ NOT NULL,
          UNIQUE (student_id, course_id)
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_question_bank (
          id TEXT PRIMARY KEY,
          subject_id TEXT NOT NULL REFERENCES ncit_subjects(id) ON DELETE CASCADE,
          type TEXT NOT NULL CHECK (type IN ('MCQ', 'PRACTICAL')),
          prompt TEXT NOT NULL,
          marks DOUBLE PRECISION NOT NULL DEFAULT 1,
          options JSONB,
          correct_option_id TEXT,
          attachment_pathname TEXT,
          attachment_name TEXT,
          attachment_size INT,
          attachment_type TEXT,
          created_at TIMESTAMPTZ NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_theory_attempts (
          id TEXT PRIMARY KEY,
          subject_id TEXT NOT NULL REFERENCES ncit_subjects(id) ON DELETE CASCADE,
          course_id TEXT NOT NULL REFERENCES ncit_courses(id) ON DELETE CASCADE,
          student_id TEXT NOT NULL REFERENCES ncit_users(id) ON DELETE CASCADE,
          question_order JSONB NOT NULL,
          option_order_map JSONB NOT NULL,
          answers JSONB NOT NULL DEFAULT '[]'::jsonb,
          flagged_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          started_at TIMESTAMPTZ NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          submitted_at TIMESTAMPTZ,
          auto_submitted BOOLEAN NOT NULL DEFAULT FALSE,
          tab_switch_count INT NOT NULL DEFAULT 0,
          total_questions INT NOT NULL DEFAULT 0,
          correct_count INT NOT NULL DEFAULT 0,
          wrong_count INT NOT NULL DEFAULT 0,
          unanswered_count INT NOT NULL DEFAULT 0,
          obtained_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'in_progress',
          approved_marks DOUBLE PRECISION,
          admin_remarks TEXT,
          approved_by TEXT,
          approved_at TIMESTAMPTZ,
          UNIQUE (subject_id, student_id)
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_practical_submissions (
          id TEXT PRIMARY KEY,
          subject_id TEXT NOT NULL REFERENCES ncit_subjects(id) ON DELETE CASCADE,
          course_id TEXT NOT NULL REFERENCES ncit_courses(id) ON DELETE CASCADE,
          student_id TEXT NOT NULL REFERENCES ncit_users(id) ON DELETE CASCADE,
          file_pathname TEXT,
          file_name TEXT,
          file_size INT,
          file_type TEXT,
          uploaded_at TIMESTAMPTZ,
          file_purged_at TIMESTAMPTZ,
          status TEXT NOT NULL DEFAULT 'submitted',
          obtained_marks DOUBLE PRECISION,
          max_marks DOUBLE PRECISION NOT NULL DEFAULT 25,
          admin_remarks TEXT,
          approved_by TEXT,
          approved_at TIMESTAMPTZ,
          UNIQUE (subject_id, student_id)
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_schedule_runs (
          execution_id TEXT PRIMARY KEY,
          schedule_name TEXT NOT NULL,
          deleted_count INT NOT NULL DEFAULT 0,
          ran_at TIMESTAMPTZ NOT NULL
        )
      `;

      await sql`ALTER TABLE ncit_courses ADD COLUMN IF NOT EXISTS enforce_schedule BOOLEAN NOT NULL DEFAULT TRUE`;
      await sql`ALTER TABLE ncit_subjects ADD COLUMN IF NOT EXISTS created_by TEXT`;
      await sql`ALTER TABLE ncit_subjects ADD COLUMN IF NOT EXISTS exam_mode TEXT NOT NULL DEFAULT 'both'`;
      await sql`ALTER TABLE ncit_question_bank ADD COLUMN IF NOT EXISTS created_by TEXT`;
      // Auto-finalize any legacy pending MCQ-only Theory attempts (no manual approval required)
      await sql`
        UPDATE ncit_theory_attempts
        SET
          status = 'approved',
          approved_marks = COALESCE(approved_marks, obtained_marks),
          approved_by = COALESCE(approved_by, 'AUTO_GRADED'),
          approved_at = COALESCE(approved_at, submitted_at, NOW())
        WHERE status = 'submitted'
      `;
      await sql`
        UPDATE ncit_subjects s
        SET created_by = c.created_by
        FROM ncit_courses c
        WHERE s.course_id = c.id AND s.created_by IS NULL
      `;
      await sql`
        UPDATE ncit_question_bank q
        SET created_by = COALESCE(s.created_by, c.created_by)
        FROM ncit_subjects s
        INNER JOIN ncit_courses c ON c.id = s.course_id
        WHERE q.subject_id = s.id AND q.created_by IS NULL
      `;
      // Keep the seeded DCA-2026 demo course unlocked by default for walkthrough testing (admin can toggle it on anytime)
      await sql`UPDATE ncit_courses SET enforce_schedule = FALSE WHERE id = 'crs_dca_2026'`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_subjects_course ON ncit_subjects (course_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_qb_subject ON ncit_question_bank (subject_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_enroll_student ON ncit_enrollments (student_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_enroll_course ON ncit_enrollments (course_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_theory_student ON ncit_theory_attempts (student_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_theory_subject ON ncit_theory_attempts (subject_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_prac_student ON ncit_practical_submissions (student_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_prac_uploaded ON ncit_practical_submissions (uploaded_at)`;

      // Backfill sample mobile numbers on demo students (keep must_change_password=false on demo accounts so clients aren't locked during walkthroughs; newly created/imported students get true!)
      await sql`UPDATE ncit_users SET mobile = COALESCE(mobile, '9876543210'), franchise_name = COALESCE(franchise_name, 'NCIT Main Center') WHERE id = 'usr_student_demo'`;
      await sql`UPDATE ncit_users SET mobile = COALESCE(mobile, '9876543211'), franchise_name = COALESCE(franchise_name, 'NCIT Main Center') WHERE id = 'usr_student_sample2'`;

      // Seed 1 sample Course + 2 Subjects + isolated Question Bank if empty
      const cnt = await sql`SELECT COUNT(*)::int AS cnt FROM ncit_courses`;
      if ((cnt[0]?.cnt ?? 0) === 0) {
        const now = new Date().toISOString();
        await sql`
          INSERT INTO ncit_courses (id, code, name, description, exam_date, start_time, duration_minutes, is_active, created_by, created_at, updated_at)
          VALUES (
            'crs_dca_2026',
            'DCA-2026',
            'Diploma in Computer Applications',
            'Foundation diploma covering computer fundamentals, office productivity, web basics, and practical lab assignments.',
            ${now.slice(0, 10)},
            '00:00',
            60,
            TRUE,
            'usr_teacher_demo',
            ${now},
            ${now}
          )
          ON CONFLICT (id) DO NOTHING
        `;

        await sql`
          INSERT INTO ncit_subjects (id, course_id, code, name, total_marks, passing_marks, practical_max_marks, practical_instructions, created_at, updated_at)
          VALUES
            ('sub_dca_101', 'crs_dca_2026', 'DCA-101', 'Computer Fundamentals', 20, 8, 25, 'Create a formatted 2-page report comparing Hardware and Software components, save as PDF or DOCX, and upload below (max 10 MB).', ${now}, ${now}),
            ('sub_dca_102', 'crs_dca_2026', 'DCA-102', 'MS Office & Spreadsheets', 20, 8, 25, 'Prepare a monthly budget spreadsheet with SUM and AVERAGE formulas, save as XLSX or PDF, and upload below (max 10 MB).', ${now}, ${now})
          ON CONFLICT (id) DO NOTHING
        `;

        // Enroll demo students in DCA-2026
        await sql`
          INSERT INTO ncit_enrollments (id, student_id, course_id, enrolled_at)
          VALUES
            ('enr_demo_1', 'usr_student_demo', 'crs_dca_2026', ${now}),
            ('enr_demo_2', 'usr_student_sample2', 'crs_dca_2026', ${now})
          ON CONFLICT DO NOTHING
        `;

        // Seed isolated MCQs + Practical prompt for DCA-101
        await sql`
          INSERT INTO ncit_question_bank (id, subject_id, type, prompt, marks, options, correct_option_id, created_at, updated_at)
          VALUES
            ('bq_101_m1', 'sub_dca_101', 'MCQ', 'Which component is considered the brain of the computer?', 5, ${JSON.stringify([
              { id: 'a', text: 'RAM' },
              { id: 'b', text: 'CPU' },
              { id: 'c', text: 'Hard Disk' },
              { id: 'd', text: 'Monitor' },
            ])}::jsonb, 'b', ${now}, ${now}),
            ('bq_101_m2', 'sub_dca_101', 'MCQ', 'Which type of memory is volatile and clears when power is turned off?', 5, ${JSON.stringify([
              { id: 'a', text: 'ROM' },
              { id: 'b', text: 'SSD' },
              { id: 'c', text: 'RAM' },
              { id: 'd', text: 'DVD' },
            ])}::jsonb, 'c', ${now}, ${now}),
            ('bq_101_m3', 'sub_dca_101', 'MCQ', '1 Kilobyte (KB) in binary standard equals how many bytes?', 5, ${JSON.stringify([
              { id: 'a', text: '1000 bytes' },
              { id: 'b', text: '1024 bytes' },
              { id: 'c', text: '512 bytes' },
              { id: 'd', text: '2048 bytes' },
            ])}::jsonb, 'b', ${now}, ${now}),
            ('bq_101_m4', 'sub_dca_101', 'MCQ', 'Which of the following is an input device?', 5, ${JSON.stringify([
              { id: 'a', text: 'Printer' },
              { id: 'b', text: 'Speaker' },
              { id: 'c', text: 'Scanner' },
              { id: 'd', text: 'Projector' },
            ])}::jsonb, 'c', ${now}, ${now}),
            ('bq_101_p1', 'sub_dca_101', 'PRACTICAL', 'Prepare a short illustrated document explaining Input, Processing, Output, and Storage devices with real-world examples. Upload your completed PDF, Word, or image file.', 25, NULL, NULL, ${now}, ${now}),
            ('bq_102_m1', 'sub_dca_102', 'MCQ', 'In Excel/Spreadsheets, every formula starts with which symbol?', 5, ${JSON.stringify([
              { id: 'a', text: '#' },
              { id: 'b', text: '=' },
              { id: 'c', text: '@' },
              { id: 'd', text: '$' },
            ])}::jsonb, 'b', ${now}, ${now}),
            ('bq_102_m2', 'sub_dca_102', 'MCQ', 'Which function returns the largest number in a selected range?', 5, ${JSON.stringify([
              { id: 'a', text: 'MAX()' },
              { id: 'b', text: 'COUNT()' },
              { id: 'c', text: 'AVERAGE()' },
              { id: 'd', text: 'MIN()' },
            ])}::jsonb, 'a', ${now}, ${now}),
            ('bq_102_m3', 'sub_dca_102', 'MCQ', 'Which shortcut key copies selected text or cells?', 5, ${JSON.stringify([
              { id: 'a', text: 'Ctrl + V' },
              { id: 'b', text: 'Ctrl + X' },
              { id: 'c', text: 'Ctrl + C' },
              { id: 'd', text: 'Ctrl + Z' },
            ])}::jsonb, 'c', ${now}, ${now}),
            ('bq_102_m4', 'sub_dca_102', 'MCQ', 'What file extension is used by modern Microsoft Word documents?', 5, ${JSON.stringify([
              { id: 'a', text: '.xlsx' },
              { id: 'b', text: '.docx' },
              { id: 'c', text: '.pptx' },
              { id: 'd', text: '.pdf' },
            ])}::jsonb, 'b', ${now}, ${now}),
            ('bq_102_p1', 'sub_dca_102', 'PRACTICAL', 'Build a 10-row Student Marks Sheet in Excel with Total, Average, and Result (PASS/FAIL) formulas and upload the XLSX or PDF file.', 25, NULL, NULL, ${now}, ${now})
          ON CONFLICT (id) DO NOTHING
        `;
      }
    })().catch((err) => {
      g.__ncitEmsInit = undefined;
      throw err;
    });
  }
  await g.__ncitEmsInit;
}

export function mapCourse(r: Record<string, unknown>): Course {
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    description: r.description ? String(r.description) : undefined,
    examDate: toDateStr(r.exam_date),
    startTime: r.start_time ? String(r.start_time) : undefined,
    durationMinutes: Number(r.duration_minutes ?? 60),
    enforceSchedule: r.enforce_schedule === undefined ? true : Boolean(r.enforce_schedule),
    isActive: Boolean(r.is_active),
    createdBy: String(r.created_by),
    createdByName: r.created_by_name ? String(r.created_by_name) : undefined,
    createdByLoginId: r.created_by_login_id ? String(r.created_by_login_id) : undefined,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
    subjectCount: r.subject_count !== undefined ? Number(r.subject_count) : undefined,
    enrollmentCount: r.enrollment_count !== undefined ? Number(r.enrollment_count) : undefined,
  };
}

export function mapSubject(r: Record<string, unknown>): Subject {
  return {
    id: String(r.id),
    courseId: String(r.course_id),
    code: String(r.code),
    name: String(r.name),
    examMode:
      r.exam_mode === 'theory' || r.exam_mode === 'practical' ? r.exam_mode : 'both',
    totalMarks: Number(r.total_marks ?? 100),
    passingMarks: Number(r.passing_marks ?? 40),
    overrideExamDate: toDateStr(r.override_exam_date),
    overrideStartTime: r.override_start_time ? String(r.override_start_time) : undefined,
    overrideDurationMinutes:
      r.override_duration_minutes !== null && r.override_duration_minutes !== undefined
        ? Number(r.override_duration_minutes)
        : undefined,
    practicalMaxMarks: Number(r.practical_max_marks ?? 0),
    practicalInstructions: r.practical_instructions ? String(r.practical_instructions) : undefined,
    createdBy: r.created_by ? String(r.created_by) : undefined,
    createdByName: r.created_by_name ? String(r.created_by_name) : undefined,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
    mcqCount: r.mcq_count !== undefined ? Number(r.mcq_count) : undefined,
    practicalCount: r.practical_count !== undefined ? Number(r.practical_count) : undefined,
    mcqTotalMarks: r.mcq_total_marks !== undefined ? Number(r.mcq_total_marks) : undefined,
  };
}

export function mapBankQuestion(r: Record<string, unknown>): BankQuestion {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    type: r.type === 'PRACTICAL' ? 'PRACTICAL' : 'MCQ',
    prompt: String(r.prompt),
    marks: Number(r.marks ?? 1),
    options: Array.isArray(r.options) ? (r.options as McqOption[]) : undefined,
    correctOptionId: r.correct_option_id ? String(r.correct_option_id) : undefined,
    attachmentPathname: r.attachment_pathname ? String(r.attachment_pathname) : undefined,
    attachmentName: r.attachment_name ? String(r.attachment_name) : undefined,
    attachmentSize: r.attachment_size !== null && r.attachment_size !== undefined ? Number(r.attachment_size) : undefined,
    attachmentType: r.attachment_type ? String(r.attachment_type) : undefined,
    createdBy: r.created_by ? String(r.created_by) : undefined,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export function mapTheoryAttempt(r: Record<string, unknown>): TheoryAttempt {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    courseId: String(r.course_id),
    studentId: String(r.student_id),
    studentName: r.student_name ? String(r.student_name) : undefined,
    enrollmentNumber: r.enrollment_number ? String(r.enrollment_number) : undefined,
    courseCode: r.course_code ? String(r.course_code) : undefined,
    courseName: r.course_name ? String(r.course_name) : undefined,
    subjectCode: r.subject_code ? String(r.subject_code) : undefined,
    subjectName: r.subject_name ? String(r.subject_name) : undefined,
    passingMarks: r.passing_marks !== undefined ? Number(r.passing_marks) : undefined,
    questionOrder: Array.isArray(r.question_order) ? (r.question_order as string[]) : [],
    optionOrderMap:
      r.option_order_map && typeof r.option_order_map === 'object'
        ? (r.option_order_map as Record<string, string[]>)
        : {},
    answers: Array.isArray(r.answers) ? (r.answers as TheoryAnswer[]) : [],
    flaggedQuestionIds: Array.isArray(r.flagged_question_ids)
      ? (r.flagged_question_ids as string[])
      : [],
    startedAt: toIso(r.started_at),
    expiresAt: toIso(r.expires_at),
    submittedAt: r.submitted_at ? toIso(r.submitted_at) : undefined,
    autoSubmitted: Boolean(r.auto_submitted),
    tabSwitchCount: Number(r.tab_switch_count ?? 0),
    totalQuestions: Number(r.total_questions ?? 0),
    correctCount: Number(r.correct_count ?? 0),
    wrongCount: Number(r.wrong_count ?? 0),
    unansweredCount: Number(r.unanswered_count ?? 0),
    obtainedMarks: Number(r.obtained_marks ?? 0),
    totalMarks: Number(r.total_marks ?? 0),
    status:
      r.status === 'approved'
        ? 'approved'
        : r.status === 'submitted'
        ? 'submitted'
        : 'in_progress',
    approvedMarks:
      r.approved_marks !== null && r.approved_marks !== undefined
        ? Number(r.approved_marks)
        : undefined,
    adminRemarks: r.admin_remarks ? String(r.admin_remarks) : undefined,
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    approvedAt: r.approved_at ? toIso(r.approved_at) : undefined,
  };
}

export function mapPracticalSubmission(r: Record<string, unknown>): PracticalSubmission {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    courseId: String(r.course_id),
    studentId: String(r.student_id),
    studentName: r.student_name ? String(r.student_name) : undefined,
    enrollmentNumber: r.enrollment_number ? String(r.enrollment_number) : undefined,
    courseCode: r.course_code ? String(r.course_code) : undefined,
    courseName: r.course_name ? String(r.course_name) : undefined,
    subjectCode: r.subject_code ? String(r.subject_code) : undefined,
    subjectName: r.subject_name ? String(r.subject_name) : undefined,
    filePathname: r.file_pathname ? String(r.file_pathname) : undefined,
    fileName: r.file_name ? String(r.file_name) : undefined,
    fileSize: r.file_size !== null && r.file_size !== undefined ? Number(r.file_size) : undefined,
    fileType: r.file_type ? String(r.file_type) : undefined,
    uploadedAt: r.uploaded_at ? toIso(r.uploaded_at) : undefined,
    filePurgedAt: r.file_purged_at ? toIso(r.file_purged_at) : undefined,
    status: r.status === 'approved' ? 'approved' : 'submitted',
    obtainedMarks:
      r.obtained_marks !== null && r.obtained_marks !== undefined
        ? Number(r.obtained_marks)
        : undefined,
    maxMarks: Number(r.max_marks ?? 0),
    adminRemarks: r.admin_remarks ? String(r.admin_remarks) : undefined,
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    approvedAt: r.approved_at ? toIso(r.approved_at) : undefined,
  };
}

export function mapSafeUser(r: Record<string, unknown>): SafeUser {
  return {
    id: String(r.id),
    loginId: String(r.login_id || r.student_id || r.id).toUpperCase(),
    name: String(r.name),
    email: r.email ? String(r.email) : undefined,
    role:
      r.role === 'admin'
        ? 'admin'
        : r.role === 'teacher'
        ? 'teacher'
        : 'student',
    studentId: r.student_id ? String(r.student_id) : undefined,
    department: r.department ? String(r.department) : undefined,
    mobile: r.mobile ? String(r.mobile) : undefined,
    address: r.address ? String(r.address) : undefined,
    franchiseName: r.franchise_name ? String(r.franchise_name) : undefined,
    mustChangePassword: Boolean(r.must_change_password),
    createdAt: toIso(r.created_at),
  };
}
