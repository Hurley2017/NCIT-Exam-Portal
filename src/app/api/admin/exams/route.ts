import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { ensureEmsSchema, getEmsSql, mapCourse, mapSubject } from '@/lib/ems-db';
import { getStore } from '@/lib/store';
import { resolveSubjectSchedule } from '@/lib/schedule';
import { computeExamTotals } from '@/lib/utils';

export interface ActiveStudentRef {
  name: string;
  regNo: string;
  startedAt: string;
}

export interface UnifiedExamItem {
  id: string;
  source: 'ems' | 'quick';
  code: string;
  title: string;
  subtitle: string;
  examTypeLabel: string;
  status: 'live' | 'open' | 'upcoming' | 'ended' | 'draft';
  teacherId: string;
  teacherName: string;
  teacherLoginId: string;
  durationMinutes: number;
  scheduleLabel: string;
  questionSummary: string;
  totalMarks: number;
  activeCount: number;
  activeStudents: ActiveStudentRef[];
  completedCount: number;
  pendingReviewCount: number;
  manageHref: string;
  resultsHref: string;
  exportHref?: string;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin' && user.role !== 'teacher') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  await ensureEmsSchema();
  const sql = getEmsSql();
  const store = await getStore();
  const userMap = new Map(store.users.map((u) => [u.id, u]));

  const isAdmin = user.role === 'admin';

  const [courseRows, subjectRows, activeTheoryRows, theoryDoneRows, pracSubRows] = await Promise.all([
    sql`SELECT * FROM ncit_courses ORDER BY code ASC`,
    isAdmin
      ? sql`
          SELECT
            s.*,
            c.created_by AS course_created_by,
            (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_count,
            (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'PRACTICAL') AS practical_count,
            (SELECT COALESCE(SUM(q.marks), 0)::float FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_total_marks
          FROM ncit_subjects s
          INNER JOIN ncit_courses c ON c.id = s.course_id
          ORDER BY c.code ASC, s.code ASC
        `
      : sql`
          SELECT
            s.*,
            c.created_by AS course_created_by,
            (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_count,
            (SELECT COUNT(*)::int FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'PRACTICAL') AS practical_count,
            (SELECT COALESCE(SUM(q.marks), 0)::float FROM ncit_question_bank q WHERE q.subject_id = s.id AND q.type = 'MCQ') AS mcq_total_marks
          FROM ncit_subjects s
          INNER JOIN ncit_courses c ON c.id = s.course_id
          WHERE c.created_by = ${user.id} OR s.created_by = ${user.id}
          ORDER BY c.code ASC, s.code ASC
        `,
    sql`
      SELECT t.subject_id, t.started_at, u.name AS student_name, u.student_id AS reg_no, u.login_id
      FROM ncit_theory_attempts t
      INNER JOIN ncit_users u ON u.id = t.student_id
      WHERE t.status = 'in_progress'
    `,
    sql`
      SELECT subject_id, COUNT(*)::int AS cnt
      FROM ncit_theory_attempts
      WHERE status <> 'in_progress'
      GROUP BY subject_id
    `,
    sql`
      SELECT
        subject_id,
        COUNT(*)::int AS total_cnt,
        COUNT(*) FILTER (WHERE status = 'submitted')::int AS pending_cnt
      FROM ncit_practical_submissions
      GROUP BY subject_id
    `,
  ]);

  const courseMap = new Map(courseRows.map((c) => {
    const mapped = mapCourse(c);
    return [mapped.id, mapped];
  }));

  const activeBySub = new Map<string, ActiveStudentRef[]>();
  for (const r of activeTheoryRows) {
    const sid = String(r.subject_id);
    const list = activeBySub.get(sid) ?? [];
    list.push({
      name: String(r.student_name),
      regNo: String(r.reg_no || r.login_id),
      startedAt: String(r.started_at),
    });
    activeBySub.set(sid, list);
  }

  const theoryDoneMap = new Map(theoryDoneRows.map((r) => [String(r.subject_id), Number(r.cnt ?? 0)]));
  const pracMap = new Map(
    pracSubRows.map((r) => [
      String(r.subject_id),
      { total: Number(r.total_cnt ?? 0), pending: Number(r.pending_cnt ?? 0) },
    ])
  );

  const items: UnifiedExamItem[] = [];

  // 1) EMS Course / Subject Exams
  for (const sr of subjectRows) {
    const sub = mapSubject(sr);
    const course = courseMap.get(sub.courseId);
    if (!course) continue;
    const sched = resolveSubjectSchedule(course, sub);
    const ownerId = sub.createdBy || course.createdBy;
    const owner = userMap.get(ownerId);
    const activeStudents = activeBySub.get(sub.id) ?? [];
    const pracStats = pracMap.get(sub.id) ?? { total: 0, pending: 0 };
    const theoryDone = theoryDoneMap.get(sub.id) ?? 0;

    let status: UnifiedExamItem['status'] = 'open';
    if (!course.isActive) {
      status = 'draft';
    } else if (sched.windowStatus === 'live') {
      status = 'live';
    } else if (sched.windowStatus === 'upcoming') {
      status = 'upcoming';
    } else if (sched.windowStatus === 'ended') {
      status = 'ended';
    } else {
      status = 'open';
    }

    const mode = sub.examMode ?? 'both';
    const examTypeLabel =
      mode === 'theory'
        ? 'Theory Only (MCQ)'
        : mode === 'practical'
        ? 'Practical Only'
        : 'Theory + Practical';

    const totalMarks =
      mode === 'theory'
        ? sub.mcqTotalMarks ?? sub.totalMarks
        : mode === 'practical'
        ? sub.practicalMaxMarks
        : (sub.mcqTotalMarks ?? 0) + sub.practicalMaxMarks;

    const qParts: string[] = [];
    if (mode !== 'practical') qParts.push(`${sub.mcqCount ?? 0} MCQ`);
    if (mode !== 'theory') qParts.push(`${sub.practicalCount ?? 0} Practical`);

    items.push({
      id: `ems_${sub.id}`,
      source: 'ems',
      code: sub.code,
      title: sub.name,
      subtitle: `${course.code} — ${course.name}`,
      examTypeLabel,
      status,
      teacherId: ownerId,
      teacherName: owner?.name || 'Unknown Teacher',
      teacherLoginId: owner?.loginId || '',
      durationMinutes: sched.durationMinutes,
      scheduleLabel: sched.examDate
        ? `${sched.examDate}${sched.startTime ? ` ${sched.startTime}` : ''}`
        : 'Open / Flexible',
      questionSummary: qParts.join(' • '),
      totalMarks,
      activeCount: activeStudents.length,
      activeStudents,
      completedCount: theoryDone + pracStats.total,
      pendingReviewCount: pracStats.pending, // MCQ-only Theory needs NO approval
      manageHref: `/admin/subjects/${sub.id}`,
      resultsHref: `/admin/approvals?courseId=${encodeURIComponent(course.id)}`,
      exportHref:
        mode !== 'practical'
          ? `/api/admin/approvals/export?format=detailed&courseId=${encodeURIComponent(course.id)}`
          : undefined,
    });
  }

  // 2) Quick Exams (Join-Code Mode)
  const visibleQuick = store.exams.filter((e) => isAdmin || e.teacherId === user.id);
  for (const e of visibleQuick) {
    const owner = userMap.get(e.teacherId);
    const totals = computeExamTotals(e.questions);
    const mcqCount = e.questions.filter((q) => q.type === 'MCQ').length;
    const saqCount = e.questions.filter((q) => q.type === 'SAQ').length;
    const exAttempts = store.attempts.filter((a) => a.examId === e.id);
    const activeAttempts = exAttempts.filter((a) => a.status === 'in_progress');
    const activeStudents: ActiveStudentRef[] = activeAttempts.map((a) => ({
      name: a.studentName,
      regNo: a.studentRoll || a.studentId,
      startedAt: a.startedAt,
    }));
    const completedCount = exAttempts.filter((a) => a.status !== 'in_progress').length;
    // Only SAQ-containing exams can have pending manual review
    const pendingReviewCount =
      saqCount > 0 ? exAttempts.filter((a) => a.status === 'submitted').length : 0;

    items.push({
      id: `quick_${e.id}`,
      source: 'quick',
      code: e.code,
      title: e.title,
      subtitle: `Subject: ${e.subject}`,
      examTypeLabel: saqCount > 0 ? 'Quick Exam (MCQ + SAQ)' : 'Quick Exam (MCQ Only)',
      status: e.isPublished ? (activeStudents.length > 0 ? 'live' : 'open') : 'draft',
      teacherId: e.teacherId,
      teacherName: owner?.name || 'Unknown Teacher',
      teacherLoginId: owner?.loginId || '',
      durationMinutes: e.durationMinutes,
      scheduleLabel: e.isPublished ? 'Join-Code Active' : 'Draft (Hidden)',
      questionSummary: saqCount > 0 ? `${mcqCount} MCQ • ${saqCount} SAQ` : `${mcqCount} MCQ`,
      totalMarks: totals.totalMarks,
      activeCount: activeStudents.length,
      activeStudents,
      completedCount,
      pendingReviewCount,
      manageHref: `/teacher/exams/${e.id}`,
      resultsHref: `/teacher/exams/${e.id}/submissions`,
      exportHref:
        completedCount > 0 ? `/api/teacher/exams/${e.id}/export?format=detailed` : undefined,
    });
  }

  // Sort: exams with active students first, then live/open, then upcoming, then ended/draft
  const statusRank: Record<UnifiedExamItem['status'], number> = {
    live: 0,
    open: 1,
    upcoming: 2,
    ended: 3,
    draft: 4,
  };
  items.sort((a, b) => {
    if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
    if (statusRank[a.status] !== statusRank[b.status]) {
      return statusRank[a.status] - statusRank[b.status];
    }
    return a.title.localeCompare(b.title);
  });

  const summary = {
    totalExams: items.length,
    activeAttemptsNow: items.reduce((s, i) => s + i.activeCount, 0),
    liveOrOpenCount: items.filter((i) => i.status === 'live' || i.status === 'open').length,
    totalCompleted: items.reduce((s, i) => s + i.completedCount, 0),
    totalPendingReview: items.reduce((s, i) => s + i.pendingReviewCount, 0),
  };

  return NextResponse.json(
    {
      viewerRole: user.role,
      summary,
      exams: items,
      generatedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
