'use client';

import React, { useEffect, useState, useRef, useCallback, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Send,
  Loader2,
  ShieldAlert,
  FileText,
  ArrowLeft,
  Flag,
  Cloud,
  CloudOff,
} from 'lucide-react';
import type { AnswerItem, Attempt, StudentQuestion } from '@/lib/types';
import { formatDuration } from '@/lib/utils';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useLanguage } from '@/components/LanguageProvider';

interface ExamMeta {
  id: string;
  code: string;
  title: string;
  subject: string;
  description?: string;
  teacherName?: string;
  durationMinutes: number;
  passingMarks: number;
  maxTabSwitches: number;
  autoSubmitOnTabLimit?: boolean;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  mcqCount?: number;
  saqCount?: number;
  totalMarks?: number;
}

export default function ExamRunnerPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const router = useRouter();
  const { notify } = useToast();
  const { t } = useLanguage();

  const [phase, setPhase] = useState<'loading' | 'intro' | 'active' | 'error'>(
    'loading'
  );
  const [error, setError] = useState('');
  const [exam, setExam] = useState<ExamMeta | null>(null);
  const [existingAttempt, setExistingAttempt] = useState<{
    id: string;
    status: string;
  } | null>(null);

  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [questions, setQuestions] = useState<StudentQuestion[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, AnswerItem>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [paletteFilter, setPaletteFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');
  const [fontScale, setFontScale] = useState<'sm' | 'base' | 'lg'>('base');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [showTabWarning, setShowTabWarning] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSaved, setLastSaved] = useState<string>('');

  const answersRef = useRef<Record<string, AnswerItem>>({});
  const flaggedRef = useRef<string[]>([]);
  const submittingRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    answersRef.current = answersMap;
  }, [answersMap]);

  useEffect(() => {
    flaggedRef.current = flaggedIds;
  }, [flaggedIds]);

  // 1. Load exam preview metadata
  useEffect(() => {
    async function loadMeta() {
      try {
        const res = await fetch(`/api/exams/${encodeURIComponent(code)}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Exam not found.');
          setPhase('error');
          return;
        }
        setExam(data.exam);
        setExistingAttempt(data.existingAttempt);
        setPhase('intro');
      } catch {
        setError('Unable to reach server.');
        setPhase('error');
      }
    }
    loadMeta();
  }, [code]);

  // 2. Submit exam helper
  const submitExam = useCallback(
    async (autoSubmitted = false) => {
      if (!attempt || submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setShowSubmitModal(false);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      try {
        const payloadAnswers = Object.values(answersRef.current);
        const res = await fetch(`/api/attempts/${attempt.id}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: payloadAnswers, autoSubmitted }),
        });
        const data = await res.json();
        if (res.ok && data.attempt) {
          if (autoSubmitted) {
            notify('Time expired — your exam was automatically submitted.', 'info');
          } else {
            notify('Exam submitted successfully!', 'success');
          }
          router.push(`/results/${data.attempt.id}`);
          router.refresh();
          return;
        }
        setError(data.error || 'Failed to submit exam.');
        submittingRef.current = false;
        setSubmitting(false);
      } catch {
        setError('Network error while submitting exam.');
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [attempt, router, notify]
  );

  // 3. Start or resume attempt
  async function handleStartExam() {
    setStarting(true);
    setError('');
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(code)}/start`, {
        method: 'POST',
      });
      if (res.status === 401) {
        router.push(`/login?role=student&next=/exam/${encodeURIComponent(code)}`);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not start exam.');
        return;
      }

      if (data.alreadySubmitted || data.expired) {
        router.push(`/results/${data.attempt.id}`);
        return;
      }

      const startedAttempt = data.attempt as Attempt;
      setAttempt(startedAttempt);
      setExam((prev) => ({ ...prev, ...data.exam }));
      setQuestions(data.questions || []);
      setTabSwitches(startedAttempt.tabSwitchCount || 0);
      setFlaggedIds(startedAttempt.flaggedQuestionIds || []);

      const initialMap: Record<string, AnswerItem> = {};
      for (const a of startedAttempt.answers || []) {
        initialMap[a.questionId] = a;
      }
      setAnswersMap(initialMap);

      const remaining = Math.max(
        0,
        Math.floor((new Date(startedAttempt.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
      setPhase('active');
    } catch {
      setError('Network error while starting exam.');
    } finally {
      setStarting(false);
    }
  }

  // 4. Countdown timer
  useEffect(() => {
    if (phase !== 'active' || !attempt) return;
    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
        submitExam(true);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [phase, attempt, submitExam]);

  // 5. Autosave helper
  const autosave = useCallback(
    async (tabSwitchDelta = 0) => {
      if (!attempt || submittingRef.current) return;
      setSaveState('saving');
      try {
        const res = await fetch(`/api/attempts/${attempt.id}/autosave`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            answers: Object.values(answersRef.current),
            flaggedQuestionIds: flaggedRef.current,
            tabSwitchDelta,
          }),
        });
        if (res.status === 409) {
          const data = await res.json().catch(() => ({}));
          if (data.alreadySubmitted) {
            submittingRef.current = true;
            notify(
              data.error || 'Your exam has been submitted.',
              'info'
            );
            router.push(`/results/${attempt.id}`);
            return;
          }
        }
        if (res.ok) {
          setSaveState('saved');
          setLastSaved(
            new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        } else {
          setSaveState('error');
        }
      } catch {
        setSaveState('error');
      }
    },
    [attempt, router, notify]
  );

  const scheduleAutosave = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      autosave(0);
    }, 1500);
  }, [autosave]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Periodic autosave every 15s
  useEffect(() => {
    if (phase !== 'active' || !attempt) return;
    const id = setInterval(() => autosave(0), 15000);
    return () => clearInterval(id);
  }, [phase, attempt, autosave]);

  // 6. Anti-cheat: tab switches + beforeunload warning
  useEffect(() => {
    if (phase !== 'active' || !attempt) return;

    function onVisibilityChange() {
      if (document.hidden && !submittingRef.current) {
        setTabSwitches((prev) => prev + 1);
        setShowTabWarning(true);
        autosave(1);
      }
    }

    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!submittingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [phase, attempt, autosave]);

  function setMcqAnswer(questionId: string, optionId: string) {
    setAnswersMap((prev) => {
      const next = {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          questionId,
          selectedOptionId: optionId,
        },
      };
      answersRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  function setSaqAnswer(questionId: string, textAnswer: string) {
    setAnswersMap((prev) => {
      const next = {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          questionId,
          textAnswer,
        },
      };
      answersRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  function toggleFlag(questionId: string) {
    setFlaggedIds((prev) => {
      const next = prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId];
      flaggedRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  // Keyboard shortcuts when not typing in textarea/input
  useEffect(() => {
    if (phase !== 'active' || showSubmitModal) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (/^[1-6]$/.test(e.key)) {
        const q = questions[currentIdx];
        const optIdx = Number(e.key) - 1;
        if (q?.type === 'MCQ' && q.options && q.options[optIdx]) {
          setMcqAnswer(q.id, q.options[optIdx].id);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (phase === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading exam...
      </div>
    );
  }

  if (phase === 'error' || !exam) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <AlertTriangle className="mx-auto h-12 w-12 text-red-500" />
        <h1 className="text-xl font-bold text-ncit-navy">Exam Unavailable</h1>
        <p className="text-sm text-slate-600">{error || 'Invalid exam code.'}</p>
        <Link
          href="/student"
          className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Student Dashboard
        </Link>
      </div>
    );
  }

  // INTRO / INSTRUCTIONS SCREEN
  if (phase === 'intro') {
    return (
      <div className="min-h-screen bg-slate-50 px-3 sm:px-4 py-6 sm:py-12">
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 pb-5">
            <BrandLogo
              variant="full"
              className="h-20 sm:h-24 w-auto self-center sm:self-auto"
              alt="NCIT Official Logo"
            />
            <div className="text-center sm:text-left min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-ncit-blue">
                  {exam.subject} • {exam.code}
                </span>
                <LanguageSwitcher compact />
              </div>
              <h1 className="mt-0.5 text-xl sm:text-2xl font-bold text-ncit-navy break-words">
                {exam.title}
              </h1>
              {exam.teacherName && (
                <p className="mt-1 text-xs text-slate-500">
                  Set by {exam.teacherName}
                </p>
              )}
            </div>
          </div>

          {exam.description && (
            <p className="text-sm leading-relaxed text-slate-600">
              {exam.description}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Duration
              </p>
              <p className="mt-1 text-lg font-bold text-ncit-navy">
                {exam.durationMinutes} min
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Total Marks
              </p>
              <p className="mt-1 text-lg font-bold text-ncit-navy">
                {exam.totalMarks}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Questions
              </p>
              <p className="mt-1 text-lg font-bold text-ncit-navy">
                {(exam.mcqCount ?? 0) + (exam.saqCount ?? 0)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Pass Marks
              </p>
              <p className="mt-1 text-lg font-bold text-ncit-navy">
                {exam.passingMarks}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2 text-xs text-amber-900">
            <div className="flex items-center gap-1.5 font-bold text-sm">
              <ShieldAlert className="h-4 w-4 text-amber-700" />
              Exam Rules &amp; Integrity Notice
            </div>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                The timer starts immediately and your exam will{' '}
                <strong>auto-submit</strong> when time reaches 00:00.
              </li>
              <li>
                Do not switch browser tabs or minimize the window. Tab switches
                are logged for your teacher (limit: {exam.maxTabSwitches}
                {exam.autoSubmitOnTabLimit
                  ? ' — exceeding will auto-submit your exam'
                  : ''}
                ).
              </li>
              <li>
                You can flag questions for review and use arrow keys (←/→) or
                number keys (1–4) to navigate MCQs quickly.
              </li>
              <li>
                MCQs are graded instantly on submission; SAQs are evaluated by
                your teacher.
              </li>
            </ul>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                <Link
                  href="/student"
                  className="text-center sm:text-left text-sm font-medium text-slate-600 hover:text-slate-900 py-2"
                >
                  ← {t('backToDashboard')}
                </Link>

            {existingAttempt && existingAttempt.status !== 'in_progress' ? (
              <Link
                href={`/results/${existingAttempt.id}`}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                View Your Evaluation
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleStartExam}
                disabled={starting}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-ncit-blue px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-ncit-blue-dark disabled:opacity-60"
              >
                {starting && <Loader2 className="h-4 w-4 animate-spin" />}
                {existingAttempt?.status === 'in_progress'
                  ? t('resumeExam')
                  : t('startExamNow')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // LIVE EXAM INTERFACE
  const currentQ = questions[currentIdx];
  const currentAns = currentQ ? answersMap[currentQ.id] : undefined;
  const isCurrentFlagged = currentQ ? flaggedIds.includes(currentQ.id) : false;

  const isQuestionAnswered = (q: StudentQuestion) => {
    const a = answersMap[q.id];
    if (!a) return false;
    return q.type === 'MCQ'
      ? Boolean(a.selectedOptionId)
      : Boolean(a.textAnswer?.trim());
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const unansweredCount = questions.length - answeredCount;
  const progressPct =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const timerTone =
    secondsLeft <= 60
      ? 'border-red-300 bg-red-50 text-red-700 animate-pulse'
      : secondsLeft <= 300
      ? 'border-amber-300 bg-amber-50 text-amber-800'
      : 'border-ncit-blue/20 bg-ncit-blue/5 text-ncit-navy';

  const promptFontClass =
    fontScale === 'sm' ? 'text-base' : fontScale === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Sticky Exam Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BrandLogo
              variant="emblem"
              emblemClassName="h-8 w-8 sm:h-9 sm:w-9"
              alt="NCIT"
            />
            <div className="min-w-0">
              <p className="truncate text-xs sm:text-sm font-bold text-ncit-navy">
                {exam.title}
              </p>
              <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-500">
                <span className="whitespace-nowrap">
                  {answeredCount}/{questions.length} done
                </span>
                <span className="hidden xs:inline-flex sm:inline-flex items-center gap-1 truncate">
                  {saveState === 'saving' ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" /> Saving...
                    </>
                  ) : saveState === 'error' ? (
                    <span className="inline-flex items-center gap-1 text-red-600">
                      <CloudOff className="h-3 w-3" /> Retry
                    </span>
                  ) : lastSaved ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <Cloud className="h-3 w-3" /> Saved
                    </span>
                  ) : null}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden sm:inline-flex">
              <LanguageSwitcher compact />
            </div>
            {tabSwitches > 0 && (
              <span
                className={`hidden md:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                  tabSwitches >= exam.maxTabSwitches
                    ? 'bg-red-600 text-white'
                    : 'bg-red-100 text-red-700'
                }`}
                title="Tab switches recorded"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {tabSwitches}/{exam.maxTabSwitches}
              </span>
            )}

            <div
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-xl border px-2.5 sm:px-3 py-1.5 font-mono text-xs sm:text-base font-extrabold tabular-nums ${timerTone}`}
              aria-label="Time remaining"
            >
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              {formatDuration(secondsLeft)}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowSubmitModal(true)}
              aria-label="Submit exam"
              className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Submit</span>
            </button>
          </div>
        </div>
        {/* Progress bar */}
        <div className="h-1 w-full bg-slate-100">
          <div
            className="h-full bg-ncit-blue transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Tab-switch Warning Banner */}
      {showTabWarning && (
        <div className="bg-red-600 px-4 py-2.5 text-center text-sm font-semibold text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-left">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Warning: Tab switch detected ({tabSwitches}/{exam.maxTabSwitches}).
              {tabSwitches >= exam.maxTabSwitches
                ? ' You have reached the warning limit — flagged for teacher review.'
                : ' This activity is logged for your teacher.'}
            </span>
            <button
              type="button"
              onClick={() => setShowTabWarning(false)}
              className="shrink-0 rounded bg-white/20 px-2.5 py-0.5 text-xs hover:bg-white/30"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-4 sm:gap-6 px-3 sm:px-6 py-4 sm:py-6 lg:grid-cols-12">
        {/* Question Area */}
        <div className="lg:col-span-8 min-w-0">
          {currentQ && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm space-y-5 sm:space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-ncit-navy px-2.5 py-1 text-xs font-bold text-white">
                    Question {currentIdx + 1} of {questions.length}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      currentQ.type === 'MCQ'
                        ? 'bg-ncit-blue/10 text-ncit-blue'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {currentQ.type === 'MCQ' ? 'Multiple Choice' : 'Short Answer'}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    {currentQ.marks} mark{currentQ.marks !== 1 ? 's' : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Font size controls */}
                  <div className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                    {(['sm', 'base', 'lg'] as const).map((sz, i) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontScale(sz)}
                        aria-label={`Set text size ${sz}`}
                        className={`rounded px-1.5 py-0.5 ${
                          fontScale === sz
                            ? 'bg-white text-ncit-navy shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {['A-', 'A', 'A+'][i]}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFlag(currentQ.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      isCurrentFlagged
                        ? 'border-amber-400 bg-amber-100 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Flag
                      className={`h-3.5 w-3.5 ${
                        isCurrentFlagged ? 'fill-amber-500 text-amber-600' : ''
                      }`}
                    />
                    {isCurrentFlagged ? 'Flagged' : 'Flag'}
                  </button>
                </div>
              </div>

              <h2
                onCopy={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
                className={`${promptFontClass} font-semibold text-slate-900 leading-relaxed select-none`}
              >
                {currentQ.prompt}
              </h2>

              {currentQ.type === 'MCQ' && currentQ.options ? (
                <div className="space-y-3">
                  {currentQ.options.map((opt, idx) => {
                    const selected = currentAns?.selectedOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMcqAnswer(currentQ.id, opt.id)}
                        className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition-all ${
                          selected
                            ? 'border-ncit-blue bg-ncit-blue/5 text-ncit-navy ring-1 ring-ncit-blue'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            selected
                              ? 'bg-ncit-blue text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="font-medium select-none">{opt.text}</span>
                      </button>
                    );
                  })}
                  <p className="text-[11px] text-slate-400">
                    Tip: Press keys 1–{currentQ.options.length} to select an option, or ←/→ to move between questions.
                  </p>
                </div>
              ) : (
                <div>
                  <textarea
                    rows={8}
                    value={currentAns?.textAnswer || ''}
                    onChange={(e) => setSaqAnswer(currentQ.id, e.target.value)}
                    placeholder="Type your answer clearly and concisely here..."
                    className="w-full rounded-xl border border-slate-300 p-4 text-sm leading-relaxed text-slate-900 focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                  />
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                    <span>
                      {(currentAns?.textAnswer || '').trim()
                        ? (currentAns?.textAnswer || '').trim().split(/\s+/).length
                        : 0}{' '}
                      words
                    </span>
                    <span>{(currentAns?.textAnswer || '').length} / 10000 chars</span>
                  </div>
                </div>
              )}

              {/* Navigation Footer */}
              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    autosave(0);
                    setCurrentIdx((i) => Math.max(0, i - 1));
                  }}
                  disabled={currentIdx === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {t('previous')}
                </button>

                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      autosave(0);
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-navy px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-navy/90"
                  >
                    {t('next')}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setShowSubmitModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Send className="h-4 w-4" />
                    {t('submitExam')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Question Navigator Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-ncit-navy">
                <FileText className="h-4 w-4 text-ncit-blue" />
                Question Palette
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {progressPct}%
              </span>
            </div>

            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {([
                ['all', `All (${questions.length})`],
                ['unanswered', `Left (${unansweredCount})`],
                ['flagged', `Flag (${flaggedIds.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaletteFilter(key)}
                  className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
                    paletteFilter === key
                      ? 'bg-white text-ncit-navy shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const answered = isQuestionAnswered(q);
                const flagged = flaggedIds.includes(q.id);
                if (paletteFilter === 'unanswered' && answered) return null;
                if (paletteFilter === 'flagged' && !flagged) return null;
                const isCurrent = idx === currentIdx;

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      autosave(0);
                      setCurrentIdx(idx);
                    }}
                    className={`relative h-10 rounded-lg text-xs font-bold transition-all ${
                      isCurrent
                        ? 'bg-ncit-navy text-white ring-2 ring-ncit-blue ring-offset-1'
                        : answered
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {idx + 1}
                    {flagged && (
                      <span
                        className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white"
                        aria-label="Flagged"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-ncit-navy" /> Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" />{' '}
                Answered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-slate-100" /> Left
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Flagged
              </span>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={showSubmitModal}
        title="Submit Your Exam?"
        description={
          <div className="space-y-3">
            <p>
              Once submitted, you cannot change your answers. Review your summary
              below:
            </p>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
              <div>
                <p className="text-lg font-extrabold text-emerald-700 tabular-nums">
                  {answeredCount}
                </p>
                <p className="text-[11px] text-slate-500">Answered</p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-red-600 tabular-nums">
                  {unansweredCount}
                </p>
                <p className="text-[11px] text-slate-500">Unanswered</p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-amber-600 tabular-nums">
                  {flaggedIds.length}
                </p>
                <p className="text-[11px] text-slate-500">Flagged</p>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Time remaining: <strong className="font-mono">{formatDuration(secondsLeft)}</strong>
            </p>
          </div>
        }
        confirmLabel="Yes, Submit Exam"
        cancelLabel="Keep Working"
        loading={submitting}
        onConfirm={() => submitExam(false)}
        onCancel={() => setShowSubmitModal(false)}
      />
    </div>
  );
}
