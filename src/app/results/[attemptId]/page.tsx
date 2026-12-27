'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  Loader2,
  Award,
  AlertTriangle,
  MessageSquare,
  Printer,
} from 'lucide-react';
import type { Attempt, McqOption } from '@/lib/types';
import { computeLetterGrade, formatDateTime } from '@/lib/utils';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

interface ReviewItem {
  id: string;
  type: 'MCQ' | 'SAQ';
  prompt: string;
  marks: number;
  options?: McqOption[];
  correctOptionId?: string;
  selectedOptionId?: string;
  textAnswer?: string;
  isCorrect?: boolean;
  marksAwarded?: number;
  feedback?: string;
}

interface ResultExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  passingMarks: number;
}

export default function ResultsPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = use(params);
  const { t } = useLanguage();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [exam, setExam] = useState<ResultExam | null>(null);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/attempts/${attemptId}`);
        if (res.status === 401) {
          window.location.href = '/login';
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Unable to load results.');
          return;
        }
        setAttempt(data.attempt);
        setExam(data.exam);
        setReview(data.review || []);
      } catch {
        setError('Network error.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [attemptId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading evaluation...
      </div>
    );
  }

  if (error || !attempt || !exam) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <p className="text-red-600 font-medium">{error || 'Result not found.'}</p>
        <Link href="/student" className="text-sm text-ncit-blue underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const isGraded = attempt.status === 'graded';
  const passed = isGraded && attempt.totalScore >= exam.passingMarks;
  const percentage =
    attempt.totalMarks > 0
      ? Math.round((attempt.totalScore / attempt.totalMarks) * 100)
      : 0;
  const passPct =
    attempt.totalMarks > 0
      ? Math.round((exam.passingMarks / attempt.totalMarks) * 100)
      : 40;
  const gradeInfo = computeLetterGrade(percentage);

  return (
    <div className="mx-auto max-w-4xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Print-only official letterhead */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-ncit-navy pb-4 mb-4">
        <BrandLogo
          variant="horizontal"
          emblemClassName="h-12 w-12"
          wordmarkClassName="h-6 w-auto"
          alt="NCIT"
        />
        <div className="text-right">
          <p className="text-sm font-bold text-ncit-navy">
            {t('instituteName')}
          </p>
          <p className="text-xs text-slate-500">
            {t('examPortal')} • {exam.subject} ({exam.code})
          </p>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            href="/student"
            className="no-print inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-ncit-blue">
              {exam.subject} • {exam.code}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-ncit-navy break-words">
              {t('evaluationHeading')} — {exam.title}
            </h1>
            <p className="text-xs text-slate-500">
              {t('candidate')}: <strong>{attempt.studentName}</strong>
              {attempt.studentRoll ? ` (${attempt.studentRoll})` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-ncit-navy shadow-sm hover:bg-slate-50 shrink-0"
        >
          <Printer className="h-4 w-4 text-ncit-blue" />
          {t('printMarkSheet')}
        </button>
      </div>

      {/* Score Summary Card */}
      <div
        className={`print-card rounded-2xl border p-6 sm:p-8 shadow-sm space-y-5 ${
          isGraded
            ? passed
              ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white'
              : 'border-red-200 bg-gradient-to-br from-red-50 to-white'
            : 'border-amber-200 bg-gradient-to-br from-amber-50 to-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold shadow-sm border border-slate-200">
                {isGraded ? (
                  passed ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700">{t('passed')}</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-red-600" />
                      <span className="text-red-700">{t('failed')}</span>
                    </>
                  )
                ) : (
                  <>
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span className="text-amber-800">
                      {t('mcqPendingSaq')}
                    </span>
                  </>
                )}
              </div>

              {isGraded && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${gradeInfo.colorClass}`}
                >
                  Grade {gradeInfo.grade} • {gradeInfo.label}
                </span>
              )}
            </div>

            <h2 className="text-3xl font-extrabold text-ncit-navy tabular-nums">
              {attempt.totalScore} / {attempt.totalMarks}{' '}
              <span className="text-lg font-semibold text-slate-500">
                marks
              </span>
            </h2>

            <p className="text-xs text-slate-600">
              Submitted {formatDateTime(attempt.submittedAt)}
              {attempt.autoSubmitted && (
                <span className="ml-2 font-semibold text-red-600">
                  (Auto-submitted:{' '}
                  {attempt.autoSubmitReason === 'tab_limit'
                    ? 'tab-switch limit'
                    : 'timeout'}
                  )
                </span>
              )}
            </p>
          </div>

          <div className="grid w-full sm:w-auto grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white p-3.5 text-center border border-slate-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                MCQ Score
              </p>
              <p className="mt-1 text-lg font-bold text-ncit-blue tabular-nums">
                {attempt.mcqScore}/{attempt.mcqTotal}
              </p>
            </div>
            <div className="rounded-xl bg-white p-3.5 text-center border border-slate-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                SAQ Score
              </p>
              <p className="mt-1 text-lg font-bold text-amber-700 tabular-nums">
                {attempt.saqTotal === 0
                  ? '—'
                  : isGraded
                  ? `${attempt.saqScore}/${attempt.saqTotal}`
                  : 'Pending'}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl bg-white p-3.5 text-center border border-slate-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                {isGraded ? 'Percentage' : 'Pass Marks'}
              </p>
              <p className="mt-1 flex items-center justify-center gap-1 text-lg font-bold text-ncit-navy tabular-nums">
                <Award className="h-4 w-4 text-ncit-blue" />
                {isGraded ? `${percentage}%` : exam.passingMarks}
              </p>
            </div>
          </div>
        </div>

        {/* Visual score bar with pass marker */}
        <div className="space-y-1.5">
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full transition-all duration-500 ${
                !isGraded
                  ? 'bg-amber-500'
                  : passed
                  ? 'bg-emerald-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-ncit-navy"
              style={{ left: `${Math.min(100, Math.max(0, passPct))}%` }}
              title={`Pass threshold: ${exam.passingMarks} marks`}
            />
          </div>
          <div className="flex justify-between text-[11px] text-slate-500">
            <span>0</span>
            <span>Pass mark: {exam.passingMarks} ({passPct}%)</span>
            <span>{attempt.totalMarks}</span>
          </div>
        </div>

        {attempt.tabSwitchCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg bg-red-100/80 px-3 py-2 text-xs font-medium text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {attempt.tabSwitchCount} tab switch(es) were recorded during your exam session.
          </div>
        )}
      </div>

      {/* Question-by-Question Review */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-ncit-navy">{t('answerBreakdown')}</h3>

        {review.map((q, idx) => (
          <div
            key={q.id}
            className="print-card rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">Q{idx + 1}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    q.type === 'MCQ'
                      ? 'bg-ncit-blue/10 text-ncit-blue'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {q.type}
                </span>
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                  q.type === 'SAQ' && typeof q.marksAwarded !== 'number'
                    ? 'bg-amber-100 text-amber-800'
                    : q.type === 'MCQ' && !q.isCorrect
                    ? 'bg-red-100 text-red-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {q.type === 'SAQ' && typeof q.marksAwarded !== 'number'
                  ? `Pending / ${q.marks}`
                  : `${q.marksAwarded ?? 0} / ${q.marks} marks`}
              </span>
            </div>

            <p className="font-semibold text-slate-900">{q.prompt}</p>

            {q.type === 'MCQ' && q.options ? (
              <div className="space-y-1.5">
                {q.options.map((opt) => {
                  const isSelected = q.selectedOptionId === opt.id;
                  const isCorrect = q.correctOptionId === opt.id;
                  let style = 'border-slate-200 bg-slate-50 text-slate-700';
                  if (isCorrect) {
                    style =
                      'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold';
                  } else if (isSelected && !isCorrect) {
                    style = 'border-red-300 bg-red-50 text-red-900';
                  }
                  return (
                    <div
                      key={opt.id}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${style}`}
                    >
                      <span>{opt.text}</span>
                      <span className="text-[11px] font-bold">
                        {isCorrect
                          ? 'Correct Answer'
                          : isSelected
                          ? 'Your Answer'
                          : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800 whitespace-pre-wrap">
                  {q.textAnswer?.trim() ? (
                    q.textAnswer
                  ) : (
                    <span className="italic text-slate-400">No answer submitted</span>
                  )}
                </div>

                {q.feedback && (
                  <div className="flex items-start gap-2 rounded-xl border border-ncit-blue/20 bg-ncit-blue/5 p-3 text-sm text-ncit-navy">
                    <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-ncit-blue" />
                    <div>
                      <span className="font-bold">Teacher Feedback:</span>{' '}
                      {q.feedback}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
