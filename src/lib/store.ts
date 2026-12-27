import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { Attempt, Exam, StoreData, User } from './types';

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'ncit-exam-portal')
  : path.join(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function getDatabaseUrl(): string {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

export function getStorageMode(): 'neon-postgres' | 'tmp' | 'file' {
  if (getDatabaseUrl()) return 'neon-postgres';
  if (IS_VERCEL) return 'tmp';
  return 'file';
}

const globalStore = globalThis as unknown as {
  __ncitSql?: NeonQueryFunction<false, false>;
  __ncitDbInitPromise?: Promise<void>;
  __ncitStore?: StoreData;
  __ncitWriteQueue?: Promise<unknown>;
};

function getSql(): NeonQueryFunction<false, false> {
  if (!globalStore.__ncitSql) {
    globalStore.__ncitSql = neon(getDatabaseUrl());
  }
  return globalStore.__ncitSql;
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function createSeedData(): StoreData {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 1000 * 60 * 35).toISOString();
  const submittedTime = new Date(Date.now() - 1000 * 60 * 22).toISOString();
  const teacherId = 'usr_teacher_demo';
  const studentId = 'usr_student_demo';
  const student2Id = 'usr_student_sample2';

  return {
    users: [
      {
        id: 'usr_admin_owner',
        loginId: 'NCIT-ADMIN',
        name: 'Institute Owner (Admin)',
        email: 'admin@ncit.edu.np',
        role: 'admin',
        department: 'Administration',
        franchiseName: 'NCIT Main Center',
        mustChangePassword: false,
        passwordHash: hashSeedPassword('admin123'),
        createdAt: now,
      },
      {
        id: teacherId,
        loginId: 'NCIT-T001',
        name: 'Prof. Aarav Sharma',
        email: 'teacher@ncit.edu.np',
        role: 'teacher',
        department: 'Computer Engineering',
        passwordHash: hashSeedPassword('teacher123'),
        createdAt: now,
      },
      {
        id: studentId,
        loginId: 'NCIT100001',
        name: 'Sita Thapa',
        role: 'student',
        studentId: 'NCIT100001',
        department: 'Computer Engineering',
        passwordHash: hashSeedPassword('student123'),
        createdAt: now,
      },
      {
        id: student2Id,
        loginId: 'NCIT100002',
        name: 'Rohan Gurung',
        role: 'student',
        studentId: 'NCIT100002',
        department: 'Computer Engineering',
        passwordHash: hashSeedPassword('student123'),
        createdAt: earlier,
      },
    ],
    exams: [
      {
        id: 'exm_cs101_demo',
        code: 'CS101-DEMO',
        title: 'Introduction to Computer Science',
        subject: 'CS101',
        description:
          'Covers fundamentals of data structures, time complexity, networking, and operating systems. Answer all MCQ and short-answer questions before the timer expires.',
        teacherId,
        durationMinutes: 15,
        passingMarks: 10,
        shuffleQuestions: true,
        shuffleOptions: true,
        maxTabSwitches: 3,
        autoSubmitOnTabLimit: false,
        isPublished: true,
        questions: [
          {
            id: 'q_mcq_1',
            type: 'MCQ',
            prompt:
              'Which data structure follows the Last-In, First-Out (LIFO) principle?',
            marks: 2,
            options: [
              { id: 'opt_1a', text: 'Queue' },
              { id: 'opt_1b', text: 'Stack' },
              { id: 'opt_1c', text: 'Binary Heap' },
              { id: 'opt_1d', text: 'Hash Table' },
            ],
            correctOptionId: 'opt_1b',
          },
          {
            id: 'q_mcq_2',
            type: 'MCQ',
            prompt:
              'What is the average-case time complexity of binary search on a sorted array of n elements?',
            marks: 2,
            options: [
              { id: 'opt_2a', text: 'O(1)' },
              { id: 'opt_2b', text: 'O(log n)' },
              { id: 'opt_2c', text: 'O(n)' },
              { id: 'opt_2d', text: 'O(n log n)' },
            ],
            correctOptionId: 'opt_2b',
          },
          {
            id: 'q_mcq_3',
            type: 'MCQ',
            prompt:
              'Which HTTP status code indicates that a request succeeded and a new resource was created?',
            marks: 2,
            options: [
              { id: 'opt_3a', text: '200 OK' },
              { id: 'opt_3b', text: '201 Created' },
              { id: 'opt_3c', text: '304 Not Modified' },
              { id: 'opt_3d', text: '404 Not Found' },
            ],
            correctOptionId: 'opt_3b',
          },
          {
            id: 'q_saq_1',
            type: 'SAQ',
            prompt:
              'Explain the difference between a process and a thread in an operating system (2–4 sentences).',
            marks: 7,
            modelAnswer:
              'A process is an independent program in execution with its own isolated memory space, while a thread is a lightweight unit of execution within a process that shares the process memory and resources with other threads in the same process. Context switching between threads is generally faster than between processes.',
          },
          {
            id: 'q_saq_2',
            type: 'SAQ',
            prompt:
              'What is database normalization, and why is it important in relational database design?',
            marks: 7,
            modelAnswer:
              'Normalization is the process of organizing database tables and relationships to reduce data redundancy and prevent update, insertion, and deletion anomalies, thereby improving data integrity and consistency.',
          },
        ],
        createdAt: earlier,
        updatedAt: now,
      },
      {
        id: 'exm_web202_demo',
        code: 'WEB202-QUIZ',
        title: 'Web Technologies Quick Quiz',
        subject: 'WEB202',
        description:
          'A short MCQ-only quiz covering HTML semantics, CSS layout, and modern HTTP security headers. Results are graded immediately.',
        teacherId,
        durationMinutes: 10,
        passingMarks: 4,
        shuffleQuestions: true,
        shuffleOptions: true,
        maxTabSwitches: 3,
        autoSubmitOnTabLimit: false,
        isPublished: true,
        questions: [
          {
            id: 'q_web_1',
            type: 'MCQ',
            prompt:
              'Which HTTP header helps mitigate clickjacking attacks by controlling framing?',
            marks: 2,
            options: [
              { id: 'opt_w1a', text: 'X-Frame-Options' },
              { id: 'opt_w1b', text: 'Accept-Language' },
              { id: 'opt_w1c', text: 'ETag' },
              { id: 'opt_w1d', text: 'Content-Length' },
            ],
            correctOptionId: 'opt_w1a',
          },
          {
            id: 'q_web_2',
            type: 'MCQ',
            prompt:
              'Which cookie attribute prevents client-side JavaScript from reading the session cookie?',
            marks: 2,
            options: [
              { id: 'opt_w2a', text: 'Path' },
              { id: 'opt_w2b', text: 'HttpOnly' },
              { id: 'opt_w2c', text: 'Max-Age' },
              { id: 'opt_w2d', text: 'Domain' },
            ],
            correctOptionId: 'opt_w2b',
          },
          {
            id: 'q_web_3',
            type: 'MCQ',
            prompt:
              'Which HTML element is most semantically appropriate for primary page navigation links?',
            marks: 2,
            options: [
              { id: 'opt_w3a', text: '<div class="menu">' },
              { id: 'opt_w3b', text: '<nav>' },
              { id: 'opt_w3c', text: '<aside>' },
              { id: 'opt_w3d', text: '<span>' },
            ],
            correctOptionId: 'opt_w3b',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ],
    attempts: [
      {
        id: 'att_sample_pending_1',
        examId: 'exm_cs101_demo',
        studentId: student2Id,
        studentName: 'Rohan Gurung',
        studentRoll: 'NCIT100002',
        questionOrder: ['q_mcq_1', 'q_mcq_2', 'q_mcq_3', 'q_saq_1', 'q_saq_2'],
        optionOrderMap: {},
        answers: [
          {
            questionId: 'q_mcq_1',
            selectedOptionId: 'opt_1b',
            isCorrect: true,
            marksAwarded: 2,
          },
          {
            questionId: 'q_mcq_2',
            selectedOptionId: 'opt_2b',
            isCorrect: true,
            marksAwarded: 2,
          },
          {
            questionId: 'q_mcq_3',
            selectedOptionId: 'opt_3a',
            isCorrect: false,
            marksAwarded: 0,
          },
          {
            questionId: 'q_saq_1',
            textAnswer:
              'A process has its own dedicated memory space and resources managed by the OS. A thread runs inside a process and shares the process memory with sibling threads, so switching between threads is lighter and faster.',
          },
          {
            questionId: 'q_saq_2',
            textAnswer:
              'Normalization decomposes relational tables into smaller related tables to eliminate duplicate data and avoid insert, update, and delete anomalies.',
          },
        ],
        flaggedQuestionIds: ['q_mcq_3'],
        startedAt: earlier,
        expiresAt: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
        submittedAt: submittedTime,
        autoSubmitted: false,
        tabSwitchCount: 1,
        status: 'submitted',
        mcqScore: 4,
        mcqTotal: 6,
        saqScore: 0,
        saqTotal: 14,
        totalScore: 4,
        totalMarks: 20,
      },
    ],
  };
}

// =========================================================================
// Neon Postgres Relational Storage
// =========================================================================

async function upsertUser(sql: NeonQueryFunction<false, false>, u: User) {
  await sql`
    INSERT INTO ncit_users (id, login_id, email, name, role, student_id, department, mobile, address, franchise_name, must_change_password, password_hash, created_at)
    VALUES (
      ${u.id},
      ${u.loginId.toUpperCase()},
      ${u.email ? u.email.toLowerCase() : null},
      ${u.name},
      ${u.role},
      ${u.studentId ? u.studentId.toUpperCase() : null},
      ${u.department ?? null},
      ${u.mobile ?? null},
      ${u.address ?? null},
      ${u.franchiseName ?? null},
      ${Boolean(u.mustChangePassword)},
      ${u.passwordHash},
      ${u.createdAt}
    )
    ON CONFLICT (id) DO UPDATE SET
      login_id = EXCLUDED.login_id,
      email = EXCLUDED.email,
      name = EXCLUDED.name,
      role = EXCLUDED.role,
      student_id = EXCLUDED.student_id,
      department = EXCLUDED.department,
      mobile = EXCLUDED.mobile,
      address = EXCLUDED.address,
      franchise_name = EXCLUDED.franchise_name,
      must_change_password = EXCLUDED.must_change_password,
      password_hash = EXCLUDED.password_hash
  `;
}

async function upsertExam(sql: NeonQueryFunction<false, false>, e: Exam) {
  await sql`
    INSERT INTO ncit_exams (
      id, code, title, subject, description, teacher_id, duration_minutes,
      passing_marks, shuffle_questions, shuffle_options, max_tab_switches,
      auto_submit_on_tab_limit, is_published, questions, created_at, updated_at
    )
    VALUES (
      ${e.id}, ${e.code}, ${e.title}, ${e.subject}, ${e.description ?? null},
      ${e.teacherId}, ${e.durationMinutes}, ${e.passingMarks},
      ${e.shuffleQuestions}, ${e.shuffleOptions}, ${e.maxTabSwitches},
      ${Boolean(e.autoSubmitOnTabLimit)}, ${e.isPublished},
      ${JSON.stringify(e.questions)}::jsonb, ${e.createdAt}, ${e.updatedAt}
    )
    ON CONFLICT (id) DO UPDATE SET
      code = EXCLUDED.code,
      title = EXCLUDED.title,
      subject = EXCLUDED.subject,
      description = EXCLUDED.description,
      duration_minutes = EXCLUDED.duration_minutes,
      passing_marks = EXCLUDED.passing_marks,
      shuffle_questions = EXCLUDED.shuffle_questions,
      shuffle_options = EXCLUDED.shuffle_options,
      max_tab_switches = EXCLUDED.max_tab_switches,
      auto_submit_on_tab_limit = EXCLUDED.auto_submit_on_tab_limit,
      is_published = EXCLUDED.is_published,
      questions = EXCLUDED.questions,
      updated_at = EXCLUDED.updated_at
  `;
}

async function upsertAttempt(sql: NeonQueryFunction<false, false>, a: Attempt) {
  await sql`
    INSERT INTO ncit_attempts (
      id, exam_id, student_id, student_name, student_roll,
      question_order, option_order_map, answers, flagged_question_ids,
      started_at, expires_at, submitted_at, auto_submitted, auto_submit_reason,
      tab_switch_count, status, mcq_score, mcq_total, saq_score, saq_total,
      total_score, total_marks
    )
    VALUES (
      ${a.id}, ${a.examId}, ${a.studentId}, ${a.studentName}, ${a.studentRoll ?? null},
      ${JSON.stringify(a.questionOrder)}::jsonb,
      ${JSON.stringify(a.optionOrderMap)}::jsonb,
      ${JSON.stringify(a.answers)}::jsonb,
      ${JSON.stringify(a.flaggedQuestionIds ?? [])}::jsonb,
      ${a.startedAt}, ${a.expiresAt}, ${a.submittedAt ?? null},
      ${Boolean(a.autoSubmitted)}, ${a.autoSubmitReason ?? null},
      ${a.tabSwitchCount}, ${a.status},
      ${a.mcqScore}, ${a.mcqTotal}, ${a.saqScore}, ${a.saqTotal},
      ${a.totalScore}, ${a.totalMarks}
    )
    ON CONFLICT (id) DO UPDATE SET
      answers = EXCLUDED.answers,
      flagged_question_ids = EXCLUDED.flagged_question_ids,
      submitted_at = EXCLUDED.submitted_at,
      auto_submitted = EXCLUDED.auto_submitted,
      auto_submit_reason = EXCLUDED.auto_submit_reason,
      tab_switch_count = EXCLUDED.tab_switch_count,
      status = EXCLUDED.status,
      mcq_score = EXCLUDED.mcq_score,
      mcq_total = EXCLUDED.mcq_total,
      saq_score = EXCLUDED.saq_score,
      saq_total = EXCLUDED.saq_total,
      total_score = EXCLUDED.total_score,
      total_marks = EXCLUDED.total_marks
  `;
}

async function ensureDbInitialized(): Promise<void> {
  if (!globalStore.__ncitDbInitPromise) {
    globalStore.__ncitDbInitPromise = (async () => {
      const sql = getSql();

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_users (
          id TEXT PRIMARY KEY,
          login_id TEXT UNIQUE,
          email TEXT UNIQUE,
          name TEXT NOT NULL,
          role TEXT NOT NULL,
          student_id TEXT,
          department TEXT,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL
        )
      `;

      // Idempotent migrations for existing tables created before Student ID auth
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS login_id TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS mobile TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS address TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS franchise_name TEXT`;
      await sql`ALTER TABLE ncit_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE`;
      await sql`ALTER TABLE ncit_users ALTER COLUMN email DROP NOT NULL`;

      // Backfill legacy seeded accounts into NCITXXXXXX format
      await sql`UPDATE ncit_users SET login_id = 'NCIT-T001' WHERE id = 'usr_teacher_demo' AND (login_id IS NULL OR login_id = '')`;
      await sql`UPDATE ncit_users SET login_id = 'NCIT100001', student_id = 'NCIT100001' WHERE id = 'usr_student_demo' AND (login_id IS NULL OR student_id LIKE 'NCIT-2026-%')`;
      await sql`UPDATE ncit_users SET login_id = 'NCIT100002', student_id = 'NCIT100002' WHERE id = 'usr_student_sample2' AND (login_id IS NULL OR student_id LIKE 'NCIT-2026-%')`;
      await sql`UPDATE ncit_users SET login_id = UPPER(COALESCE(NULLIF(student_id, ''), id)) WHERE login_id IS NULL OR login_id = ''`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_ncit_users_login_id ON ncit_users (login_id)`;

      // Ensure Owner / Admin account exists (idempotent)
      const adminHash = hashSeedPassword('admin123');
      await sql`
        INSERT INTO ncit_users (id, login_id, email, name, role, student_id, department, franchise_name, must_change_password, password_hash, created_at)
        VALUES ('usr_admin_owner', 'NCIT-ADMIN', 'admin@ncit.edu.np', 'Institute Owner (Admin)', 'admin', NULL, 'Administration', 'NCIT Main Center', FALSE, ${adminHash}, NOW())
        ON CONFLICT (id) DO NOTHING
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_exams (
          id TEXT PRIMARY KEY,
          code TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          subject TEXT NOT NULL,
          description TEXT,
          teacher_id TEXT NOT NULL,
          duration_minutes INT NOT NULL,
          passing_marks DOUBLE PRECISION NOT NULL,
          shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
          shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
          max_tab_switches INT NOT NULL DEFAULT 3,
          auto_submit_on_tab_limit BOOLEAN NOT NULL DEFAULT FALSE,
          is_published BOOLEAN NOT NULL DEFAULT FALSE,
          questions JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ncit_attempts (
          id TEXT PRIMARY KEY,
          exam_id TEXT NOT NULL REFERENCES ncit_exams(id) ON DELETE CASCADE,
          student_id TEXT NOT NULL,
          student_name TEXT NOT NULL,
          student_roll TEXT,
          question_order JSONB NOT NULL,
          option_order_map JSONB NOT NULL,
          answers JSONB NOT NULL,
          flagged_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          started_at TIMESTAMPTZ NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          submitted_at TIMESTAMPTZ,
          auto_submitted BOOLEAN NOT NULL DEFAULT FALSE,
          auto_submit_reason TEXT,
          tab_switch_count INT NOT NULL DEFAULT 0,
          status TEXT NOT NULL,
          mcq_score DOUBLE PRECISION NOT NULL DEFAULT 0,
          mcq_total DOUBLE PRECISION NOT NULL DEFAULT 0,
          saq_score DOUBLE PRECISION NOT NULL DEFAULT 0,
          saq_total DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_score DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
          UNIQUE (exam_id, student_id)
        )
      `;

      await sql`UPDATE ncit_attempts SET student_roll = 'NCIT100002' WHERE student_id = 'usr_student_sample2' AND student_roll = 'NCIT-2026-002'`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_exams_teacher ON ncit_exams (teacher_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_attempts_exam ON ncit_attempts (exam_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_ncit_attempts_student ON ncit_attempts (student_id)`;

      const existingUsers = await sql`SELECT COUNT(*)::int AS cnt FROM ncit_users`;
      if ((existingUsers[0]?.cnt ?? 0) === 0) {
        const seed = createSeedData();
        for (const u of seed.users) {
          await upsertUser(sql, u);
        }
        for (const e of seed.exams) {
          await upsertExam(sql, e);
        }
        for (const a of seed.attempts) {
          await upsertAttempt(sql, a);
        }
      }
    })().catch((err) => {
      globalStore.__ncitDbInitPromise = undefined;
      throw err;
    });
  }
  await globalStore.__ncitDbInitPromise;
}

function toIso(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

async function readFromDb(): Promise<StoreData> {
  await ensureDbInitialized();
  const sql = getSql();

  const [userRows, examRows, attemptRows] = await Promise.all([
    sql`SELECT * FROM ncit_users ORDER BY created_at ASC`,
    sql`SELECT * FROM ncit_exams ORDER BY created_at ASC`,
    sql`SELECT * FROM ncit_attempts ORDER BY started_at ASC`,
  ]);

  const users: User[] = userRows.map((r) => ({
    id: String(r.id),
    loginId: String(r.login_id || r.student_id || r.id).toUpperCase(),
    email: r.email ? String(r.email) : undefined,
    name: String(r.name),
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
    passwordHash: String(r.password_hash),
    createdAt: toIso(r.created_at),
  }));

  const exams: Exam[] = examRows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    title: String(r.title),
    subject: String(r.subject),
    description: r.description ? String(r.description) : undefined,
    teacherId: String(r.teacher_id),
    durationMinutes: Number(r.duration_minutes),
    passingMarks: Number(r.passing_marks),
    shuffleQuestions: Boolean(r.shuffle_questions),
    shuffleOptions: Boolean(r.shuffle_options),
    maxTabSwitches: Number(r.max_tab_switches),
    autoSubmitOnTabLimit: Boolean(r.auto_submit_on_tab_limit),
    isPublished: Boolean(r.is_published),
    questions: Array.isArray(r.questions) ? r.questions : [],
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  }));

  const attempts: Attempt[] = attemptRows.map((r) => ({
    id: String(r.id),
    examId: String(r.exam_id),
    studentId: String(r.student_id),
    studentName: String(r.student_name),
    studentRoll: r.student_roll ? String(r.student_roll) : undefined,
    questionOrder: Array.isArray(r.question_order) ? r.question_order : [],
    optionOrderMap:
      r.option_order_map && typeof r.option_order_map === 'object'
        ? (r.option_order_map as Record<string, string[]>)
        : {},
    answers: Array.isArray(r.answers) ? r.answers : [],
    flaggedQuestionIds: Array.isArray(r.flagged_question_ids)
      ? r.flagged_question_ids
      : [],
    startedAt: toIso(r.started_at),
    expiresAt: toIso(r.expires_at),
    submittedAt: r.submitted_at ? toIso(r.submitted_at) : undefined,
    autoSubmitted: Boolean(r.auto_submitted),
    autoSubmitReason:
      r.auto_submit_reason === 'tab_limit'
        ? 'tab_limit'
        : r.auto_submit_reason === 'timeout'
        ? 'timeout'
        : undefined,
    tabSwitchCount: Number(r.tab_switch_count),
    status:
      r.status === 'graded'
        ? 'graded'
        : r.status === 'submitted'
        ? 'submitted'
        : 'in_progress',
    mcqScore: Number(r.mcq_score),
    mcqTotal: Number(r.mcq_total),
    saqScore: Number(r.saq_score),
    saqTotal: Number(r.saq_total),
    totalScore: Number(r.total_score),
    totalMarks: Number(r.total_marks),
  }));

  return { users, exams, attempts };
}

async function syncDbDiff(before: StoreData, after: StoreData): Promise<void> {
  const sql = getSql();

  const beforeUsers = new Map(before.users.map((u) => [u.id, JSON.stringify(u)]));
  const afterUserIds = new Set(after.users.map((u) => u.id));
  for (const u of after.users) {
    if (beforeUsers.get(u.id) !== JSON.stringify(u)) {
      await upsertUser(sql, u);
    }
  }
  for (const u of before.users) {
    if (!afterUserIds.has(u.id)) {
      await sql`DELETE FROM ncit_users WHERE id = ${u.id}`;
    }
  }

  const beforeExams = new Map(before.exams.map((e) => [e.id, JSON.stringify(e)]));
  const afterExamIds = new Set(after.exams.map((e) => e.id));
  for (const e of after.exams) {
    if (beforeExams.get(e.id) !== JSON.stringify(e)) {
      await upsertExam(sql, e);
    }
  }
  for (const e of before.exams) {
    if (!afterExamIds.has(e.id)) {
      await sql`DELETE FROM ncit_exams WHERE id = ${e.id}`;
    }
  }

  const beforeAttempts = new Map(
    before.attempts.map((a) => [a.id, JSON.stringify(a)])
  );
  const afterAttemptIds = new Set(after.attempts.map((a) => a.id));
  for (const a of after.attempts) {
    if (beforeAttempts.get(a.id) !== JSON.stringify(a)) {
      await upsertAttempt(sql, a);
    }
  }
  for (const a of before.attempts) {
    if (!afterAttemptIds.has(a.id)) {
      await sql`DELETE FROM ncit_attempts WHERE id = ${a.id}`;
    }
  }
}

// =========================================================================
// Local JSON File Fallback
// =========================================================================

function readOrSeedFile(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const seed = createSeedData();
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(seed, null, 2), 'utf8');
      fs.renameSync(tmpPath, STORE_PATH);
      return seed;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    return JSON.parse(raw) as StoreData;
  } catch {
    return createSeedData();
  }
}

function persistFile(data: StoreData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Graceful fallback
  }
}

export async function getStore(): Promise<StoreData> {
  if (getDatabaseUrl()) {
    return readFromDb();
  }
  if (!globalStore.__ncitStore) {
    globalStore.__ncitStore = readOrSeedFile();
  }
  return globalStore.__ncitStore;
}

export async function updateStore<T>(
  updater: (store: StoreData) => T | Promise<T>
): Promise<T> {
  if (getDatabaseUrl()) {
    const store = await readFromDb();
    const snapshot = JSON.parse(JSON.stringify(store)) as StoreData;
    const result = await updater(store);
    await syncDbDiff(snapshot, store);
    return result;
  }

  const previous = globalStore.__ncitWriteQueue || Promise.resolve();
  const run = async (): Promise<T> => {
    const store = await getStore();
    const result = await updater(store);
    globalStore.__ncitStore = store;
    persistFile(store);
    return result;
  };

  const next = previous.then(run, run);
  globalStore.__ncitWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}
