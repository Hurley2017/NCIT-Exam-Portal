'use client';

import React, { useEffect, useState, useRef, useCallback, use } from 'react';
import Link from 'next/link';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Flag,
  ArrowLeft,
  Award,
  MinusCircle,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { formatDuration } from '@/lib/utils';
import type { Course, ResolvedSchedule, StudentBankMcq, Subject, TheoryAttempt } from '@/lib/ems-types';

export default function TheoryExamPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = use(params);
  const { notify } = useToast();
  const { t } = useLanguage();

  const [phase, setPhase] = useState<'loading' | 'active' | 'result' | 'error'>('loading');
  const [error, setError] = useState('');
  const [course, setCourse] = useState<Course | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [schedule, setSchedule] = useState<ResolvedSchedule | null>(null);
  const [attempt, setAttempt] = useState<TheoryAttempt | null>(null);
  const [questions, setQuestions] = useState<StudentBankMcq[]>([]);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [showTabWarn, setShowTabWarn] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const answersRef = useRef<Record<string, string>>({});
  const flaggedRef = useRef<string[]>([]);
  const submittingRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    flaggedRef.current = flagged;
  }, [flagged]);

  useEffect(() => {
    async function startOrResume() {
      try {
        const res = await fetch(`/api/student/subjects/${subjectId}/theory/start`, {
          method: 'POST',
        });
        if (res.status === 401) {
          window.location.href = '/login?role=student';
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Could not start Theory exam.');
          setPhase('error');
          return;
        }
        setCourse(data.course);
        setSubject(data.subject);
        setSchedule(data.schedule);
        setAttempt(data.attempt);

        if (data.alreadySubmitted || data.expired || data.attempt.status !== 'in_progress') {
          setPhase('result');
          return;
        }

        setQuestions(data.questions || []);
        const initAns: Record<string, string> = {};
        for (const a of data.attempt.answers || []) {
          if (a.selectedOptionId) initAns[a.questionId] = a.selectedOptionId;
        }
        setAnswers(initAns);
        setFlagged(data.attempt.flaggedQuestionIds || []);
        setTabSwitches(data.attempt.tabSwitchCount || 0);
        setSecondsLeft(
          Math.max(0, Math.floor((new Date(data.attempt.expiresAt).getTime() - Date.now()) / 1000))
        );
        setPhase('active');
      } catch {
        setError('Network error while starting Theory exam.');
        setPhase('error');
      }
    }
    startOrResume();
  }, [subjectId]);

  const submitExam = useCallback(
    async (autoSubmitted = false) => {
      if (!attempt || submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setShowSubmitModal(false);
      try {
        const payload = Object.entries(answersRef.current).map(([questionId, selectedOptionId]) => ({
          questionId,
          selectedOptionId,
        }));
        const res = await fetch(`/api/student/theory/${attempt.id}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: payload, autoSubmitted }),
        });
        const data = await res.json();
        if (res.ok && data.attempt) {
          setAttempt(data.attempt);
          setPhase('result');
          notify(
            autoSubmitted
              ? 'Time expired — exam auto-submitted.'
              : 'Theory exam submitted! View your instant results below.',
            'success'
          );
          return;
        }
        submittingRef.current = false;
        notify(data.error || 'Submission failed.', 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [attempt, notify]
  );

  // Countdown timer
  useEffect(() => {
    if (phase !== 'active' || !attempt) return;
    const id = setInterval(() => {
      const rem = Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) {
        clearInterval(id);
        submitExam(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase, attempt, submitExam]);

  const autosave = useCallback(
    async (tabSwitchDelta = 0) => {
      if (!attempt || submittingRef.current) return;
      try {
        const res = await fetch(`/api/student/theory/${attempt.id}/autosave`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            answers: Object.entries(answersRef.current).map(([questionId, selectedOptionId]) => ({
              questionId,
              selectedOptionId,
            })),
            flaggedQuestionIds: flaggedRef.current,
            tabSwitchDelta,
          }),
        });
        if (res.status === 409) {
          const data = await res.json().catch(() => ({}));
          if (data.attempt) {
            submittingRef.current = true;
            setAttempt(data.attempt);
            setPhase('result');
          }
        }
      } catch {
        // ignore transient network glitches
      }
    },
    [attempt]
  );

  // Visibility tab-switch tracking
  useEffect(() => {
    if (phase !== 'active' || !attempt) return;
    function onVis() {
      if (document.hidden && !submittingRef.current) {
        setTabSwitches((prev) => prev + 1);
        setShowTabWarn(true);
        autosave(1);
      }
    }
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [phase, attempt, autosave]);

  if (phase === 'loading') {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Preparing Theory exam...
      </div>
    );
  }

  if (phase === 'error' || !attempt || !subject) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <AlertTriangle className="mx-auto h-10 w-10 text-red-500" />
        <p className="text-sm text-slate-700">{error || 'Exam unavailable.'}</p>
        <Link
          href={`/student/subjects/${subjectId}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </div>
    );
  }

  // INSTANT THEORY RESULT SCREEN
  if (phase === 'result') {
    const approved = attempt.status === 'approved';
    const finalMarks = approved
      ? attempt.approvedMarks ?? attempt.obtainedMarks
      : attempt.obtainedMarks;
    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-6 py-8 space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6 text-center">
          <BrandLogo variant="horizontal" emblemClassName="h-9 w-9" wordmarkClassName="h-4 w-auto" className="mx-auto" />
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                approved
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {approved ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Approved &amp; Finalized
                </>
              ) : (
                'Submitted — Instant Provisional Result (Pending Admin Approval)'
              )}
            </span>
            <h1 className="mt-3 text-2xl font-bold text-ncit-navy">
              {subject.name} — Theory Exam
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {course?.code} • {subject.code}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-600" />
              <p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
                {attempt.correctCount}
              </p>
              <p className="text-[11px] font-semibold text-emerald-900">{t('correctAnswers')}</p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <XCircle className="mx-auto h-5 w-5 text-red-600" />
              <p className="mt-1 text-2xl font-extrabold text-red-700 tabular-nums">
                {attempt.wrongCount}
              </p>
              <p className="text-[11px] font-semibold text-red-900">{t('wrongAnswers')}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <MinusCircle className="mx-auto h-5 w-5 text-slate-500" />
              <p className="mt-1 text-2xl font-extrabold text-slate-700 tabular-nums">
                {attempt.unansweredCount}
              </p>
              <p className="text-[11px] font-semibold text-slate-600">{t('unanswered')}</p>
            </div>
            <div className="rounded-xl border border-ncit-blue/30 bg-ncit-blue/5 p-4">
              <Award className="mx-auto h-5 w-5 text-ncit-blue" />
              <p className="mt-1 text-2xl font-extrabold text-ncit-navy tabular-nums">
                {finalMarks}/{attempt.totalMarks}
              </p>
              <p className="text-[11px] font-semibold text-ncit-blue">{t('obtainedMarks')}</p>
            </div>
          </div>

          {attempt.adminRemarks && (
            <div className="rounded-xl border border-ncit-blue/20 bg-ncit-blue/5 p-3.5 text-sm text-ncit-navy text-left">
              <strong>Admin Remarks:</strong> {attempt.adminRemarks}
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href={`/student/subjects/${subjectId}`}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t('backToExamModes')}
            </Link>
            <Link
              href="/student/results"
              className="rounded-xl bg-ncit-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
            >
              {t('viewAllResults')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE THEORY MCQ EXAM ENGINE + TELEMETRY HUD
  const q = questions[currentIdx];
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const isFlagged = q ? flagged.includes(q.id) : false;
  const totalMarks = questions.reduce((s, item) => s + item.marks, 0);
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      {/* Telemetry HUD Header */}
      <div className="sticky top-16 z-30 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto max-w-6xl px-3 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold text-ncit-blue">
                {course?.code} • {subject.code}
              </p>
              <h1 className="truncate text-sm sm:text-base font-bold text-ncit-navy">
                {subject.name} — Theory Exam
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm sm:text-base font-extrabold tabular-nums ${
                  secondsLeft <= 60
                    ? 'border-red-300 bg-red-50 text-red-700 animate-pulse'
                    : secondsLeft <= 300
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-ncit-blue/20 bg-ncit-blue/5 text-ncit-navy'
                }`}
              >
                <Clock className="h-4 w-4" />
                {formatDuration(secondsLeft)}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{t('finalSubmit')}</span>
              </button>
            </div>
          </div>

          {/* Exam Metadata HUD Strip */}
          <div className="mt-2.5 grid grid-cols-4 gap-2 text-center text-[10px] sm:text-xs">
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1">
              <span className="text-slate-500 block">{t('questions')}</span>
              <strong className="text-ncit-navy">{questions.length}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1">
              <span className="text-slate-500 block">{t('totalMarks')}</span>
              <strong className="text-ncit-navy">{totalMarks}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1">
              <span className="text-slate-500 block">{t('allotted')}</span>
              <strong className="text-ncit-navy">{schedule?.durationMinutes}m</strong>
            </div>
            <div className="rounded-lg bg-ncit-blue/5 border border-ncit-blue/20 px-2 py-1">
              <span className="text-ncit-blue block">{t('progress')}</span>
              <strong className="text-ncit-navy">
                {answeredCount}/{questions.length} ({progressPct}%)
              </strong>
            </div>
          </div>
        </div>
        <div className="h-1 w-full bg-slate-100">
          <div className="h-full bg-ncit-blue transition-all" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {showTabWarn && (
        <div className="bg-red-600 px-4 py-2 text-center text-xs sm:text-sm font-semibold text-white flex items-center justify-between gap-3">
          <span>
            Warning: Tab switch detected ({tabSwitches} recorded).
          </span>
          <button
            type="button"
            onClick={() => setShowTabWarn(false)}
            className="rounded bg-white/20 px-2 py-0.5 text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl gap-5 px-3 sm:px-6 pt-5 lg:grid-cols-12">
        <div className="lg:col-span-8 min-w-0">
          {q && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-ncit-navy px-2.5 py-1 text-xs font-bold text-white">
                    Q{currentIdx + 1} / {questions.length}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{q.marks} marks</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = isFlagged
                      ? flagged.filter((id) => id !== q.id)
                      : [...flagged, q.id];
                    setFlagged(next);
                    flaggedRef.current = next;
                    autosave(0);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    isFlagged
                      ? 'border-amber-400 bg-amber-100 text-amber-900'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {isFlagged ? 'Flagged' : 'Flag'}
                </button>
              </div>

              <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed select-none">
                {q.prompt}
              </h2>

              <div className="space-y-2.5">
                {q.options.map((opt, idx) => {
                  const selected = answers[q.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const next = { ...answers, [q.id]: opt.id };
                        setAnswers(next);
                        answersRef.current = next;
                        autosave(0);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${
                        selected
                          ? 'border-ncit-blue bg-ncit-blue/5 text-ncit-navy ring-1 ring-ncit-blue'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          selected ? 'bg-ncit-blue text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="font-medium select-none">{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> {t('previous')}
                </button>
                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-navy px-4 py-2 text-sm font-semibold text-white"
                  >
                    {t('next')} <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white"
                  >
                    <Send className="h-4 w-4" /> {t('finalSubmit')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-ncit-navy">{t('questionPalette')}</h3>
            <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
              {questions.map((item, idx) => {
                const isAns = Boolean(answers[item.id]);
                const isFl = flagged.includes(item.id);
                const isCurr = idx === currentIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`relative h-10 rounded-lg text-xs font-bold ${
                      isCurr
                        ? 'bg-ncit-navy text-white ring-2 ring-ncit-blue'
                        : isAns
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {idx + 1}
                    {isFl && (
                      <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={showSubmitModal}
        title="Final Submit Theory Exam?"
        description={
          <p>
            You have answered <strong>{answeredCount}</strong> of{' '}
            <strong>{questions.length}</strong> questions (time left:{' '}
            <strong className="font-mono">{formatDuration(secondsLeft)}</strong>). Once
            submitted, your provisional result will be calculated immediately.
          </p>
        }
        confirmLabel="Final Submit"
        loading={submitting}
        onConfirm={() => submitExam(false)}
        onCancel={() => setShowSubmitModal(false)}
      />
    </div>
  );
}
