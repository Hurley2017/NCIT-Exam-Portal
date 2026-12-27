'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Award,
  FileText,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import { useLanguage } from '@/components/LanguageProvider';

interface StudentAttemptRow {
  id: string;
  examCode: string;
  examTitle: string;
  examSubject: string;
  passingMarks: number;
  status: 'in_progress' | 'submitted' | 'graded';
  mcqScore: number;
  mcqTotal: number;
  saqScore: number;
  saqTotal: number;
  totalScore: number;
  totalMarks: number;
  submittedAt?: string;
  startedAt: string;
}

interface AvailableExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  teacherName: string;
  durationMinutes: number;
  mcqCount: number;
  saqCount: number;
  totalMarks: number;
  inProgress: boolean;
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [attempts, setAttempts] = useState<StudentAttemptRow[]>([]);
  const [available, setAvailable] = useState<AvailableExam[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [attRes, availRes] = await Promise.all([
          fetch('/api/student/attempts'),
          fetch('/api/student/available'),
        ]);
        if (attRes.status === 401 || attRes.status === 403) {
          window.location.href = '/login?role=student';
          return;
        }
        const attData = await attRes.json();
        setAttempts(attData.attempts || []);
        if (availRes.ok) {
          const availData = await availRes.json();
          setAvailable(availData.exams || []);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const stats = useMemo(() => {
    const completed = attempts.filter((a) => a.status !== 'in_progress');
    const graded = attempts.filter((a) => a.status === 'graded');
    const pending = attempts.filter((a) => a.status === 'submitted').length;
    const avgPct =
      graded.length > 0
        ? Math.round(
            graded.reduce(
              (s, a) => s + (a.totalMarks > 0 ? (a.totalScore / a.totalMarks) * 100 : 0),
              0
            ) / graded.length
          )
        : null;
    return { taken: completed.length, pending, avgPct };
  }, [attempts]);

  function handleJoinExam(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned || !/^[A-Z0-9-]{3,24}$/.test(cleaned)) {
      setJoinError('Please enter a valid exam code (letters, numbers, hyphens).');
      return;
    }
    setJoinError('');
    router.push(`/exam/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ncit-navy sm:text-3xl">
          {t('studentDashTitle')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {t('studentDashSub')}
        </p>
      </div>

      {/* Join Exam Banner */}
      <div className="rounded-2xl border border-ncit-blue/20 bg-gradient-to-br from-ncit-navy to-ncit-blue p-5 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <KeyRound className="h-3.5 w-3.5" />
              {t('joinByCodeBadge')}
            </div>
            <h2 className="text-xl font-bold">{t('joinBannerTitle')}</h2>
            <p className="text-sm text-blue-100">
              {t('joinBannerSub')}
            </p>
          </div>

          <form onSubmit={handleJoinExam} className="flex flex-col sm:flex-row w-full lg:max-w-md gap-2">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setJoinError('');
              }}
              placeholder="e.g. CS101-A9K2"
              aria-label="Exam code"
              className="flex-1 min-w-0 rounded-xl border border-white/20 bg-white/95 px-4 py-2.5 font-mono text-sm font-semibold uppercase tracking-wider text-ncit-navy placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
            />
            <button
              type="submit"
              className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-ncit-navy shadow-sm hover:bg-amber-300 transition-colors"
            >
              {t('joinBtn')}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        {joinError && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-200">
            <AlertCircle className="h-3.5 w-3.5" />
            {joinError}
          </p>
        )}
      </div>

      {/* Quick Metrics */}
      {!loading && attempts.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('examsSubmitted')}
            </p>
            <p className="mt-1 text-2xl font-bold text-ncit-navy tabular-nums">
              {stats.taken}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('avgScoreGraded')}
            </p>
            <p className="mt-1 text-2xl font-bold text-ncit-blue tabular-nums">
              {stats.avgPct !== null ? `${stats.avgPct}%` : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('pendingSaqReview')}
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
              {stats.pending}
            </p>
          </div>
        </div>
      )}

      {/* Available Published Exams */}
      {!loading && available.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-ncit-blue" />
            <h2 className="text-lg font-bold text-ncit-navy">
              {t('availableExamsTitle')}
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {available.map((e) => (
              <div
                key={e.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 hover:border-ncit-blue/40 hover:shadow-sm transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-ncit-blue/10 px-2 py-0.5 text-xs font-bold text-ncit-blue">
                      {e.subject}
                    </span>
                    <code className="text-xs font-bold text-slate-500">
                      {e.code}
                    </code>
                  </div>
                  <h3 className="text-base font-bold text-ncit-navy">
                    {e.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" />
                      {e.teacherName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {e.durationMinutes} min
                    </span>
                    <span>
                      {e.mcqCount} MCQ{e.saqCount > 0 ? ` • ${e.saqCount} SAQ` : ''}
                    </span>
                    <span>{e.totalMarks} marks</span>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <Link
                    href={`/exam/${encodeURIComponent(e.code)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-navy px-4 py-2 text-xs font-semibold text-white hover:bg-ncit-navy/90 transition-colors"
                  >
                    {e.inProgress ? t('resumeExam') : t('startExam')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Attempts History */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-ncit-navy">{t('examHistoryTitle')}</h2>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
            {t('loadingAttempts')}
          </div>
        ) : attempts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-semibold text-ncit-navy">
              {t('noExamsTaken')}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {t('noExamsTakenSub')}
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {attempts.map((a) => {
              const passed =
                a.status === 'graded' && a.totalScore >= a.passingMarks;
              return (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {a.examSubject}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          a.status === 'graded'
                            ? passed
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                            : a.status === 'submitted'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {a.status === 'graded' ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            {passed ? t('gradedPassed') : t('gradedFailed')}
                          </>
                        ) : a.status === 'submitted' ? (
                          <>
                            <Clock className="h-3 w-3" />
                            {t('saqPendingBadge')}
                          </>
                        ) : (
                          t('inProgress')
                        )}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-ncit-navy">
                      {a.examTitle}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Code: <code className="font-semibold">{a.examCode}</code> •{' '}
                      {a.status === 'in_progress'
                        ? `Started ${formatDateTime(a.startedAt)}`
                        : `Submitted ${formatDateTime(a.submittedAt)}`}
                    </p>
                  </div>

                  <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-4 border-t border-slate-100 sm:border-t-0 pt-3 sm:pt-0">
                    {a.status !== 'in_progress' && (
                      <div className="text-left sm:text-right">
                        <div className="flex items-center justify-end gap-1 text-lg font-extrabold text-ncit-navy tabular-nums">
                          <Award className="h-4 w-4 text-ncit-blue" />
                          {a.totalScore} / {a.totalMarks}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          MCQ: {a.mcqScore}/{a.mcqTotal}
                          {a.saqTotal > 0 &&
                            (a.status === 'graded'
                              ? ` • SAQ: ${a.saqScore}/${a.saqTotal}`
                              : ' • SAQ pending')}
                        </div>
                      </div>
                    )}

                    <Link
                      href={
                        a.status === 'in_progress'
                          ? `/exam/${a.examCode}`
                          : `/results/${a.id}`
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-xs font-semibold text-white hover:bg-ncit-blue-dark"
                    >
                      {a.status === 'in_progress' ? t('resumeExam') : t('viewEvaluation')}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
