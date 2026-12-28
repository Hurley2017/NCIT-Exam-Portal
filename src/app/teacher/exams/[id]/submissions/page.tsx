'use client';

import React, { useEffect, useState, useMemo, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Save,
  UserCheck,
  Download,
  Search,
  BarChart3,
} from 'lucide-react';
import type { Attempt, Exam } from '@/lib/types';
import { formatDateTime } from '@/lib/utils';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';

export default function SubmissionsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { notify } = useToast();
  const { t } = useLanguage();
  const [exam, setExam] = useState<(Exam & { teacherName?: string; teacherLoginId?: string }) | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'submitted' | 'graded' | 'flagged'>('all');

  const [draftGrades, setDraftGrades] = useState<
    Record<string, { marks: string; feedback: string }>
  >({});

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch(`/api/teacher/exams/${id}/submissions`);
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/login?role=teacher';
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load submissions');
        return;
      }
      setExam(data.exam);
      setAttempts(data.attempts || []);
      if (data.attempts?.length && !selectedId) {
        setSelectedId(data.attempts[0].id);
      }
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const filteredAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attempts.filter((a) => {
      if (filter === 'submitted' && a.status !== 'submitted') return false;
      if (filter === 'graded' && a.status !== 'graded') return false;
      if (filter === 'flagged' && a.tabSwitchCount === 0) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        (a.studentRoll || '').toLowerCase().includes(q)
      );
    });
  }, [attempts, search, filter]);

  const analytics = useMemo(() => {
    const completed = attempts.filter((a) => a.status !== 'in_progress');
    const graded = attempts.filter((a) => a.status === 'graded');
    const flagged = attempts.filter((a) => a.tabSwitchCount > 0).length;
    const pending = attempts.filter((a) => a.status === 'submitted').length;
    const avgScore =
      graded.length > 0
        ? Math.round(
            (graded.reduce((s, a) => s + a.totalScore, 0) / graded.length) * 10
          ) / 10
        : null;
    const highest =
      completed.length > 0
        ? Math.max(...completed.map((a) => a.totalScore))
        : null;
    const passCount =
      exam && graded.length > 0
        ? graded.filter((a) => a.totalScore >= exam.passingMarks).length
        : 0;
    const passRate =
      graded.length > 0 ? Math.round((passCount / graded.length) * 100) : null;
    return { total: completed.length, pending, flagged, avgScore, highest, passRate };
  }, [attempts, exam]);

  const selectedAttempt = attempts.find((a) => a.id === selectedId) || null;

  useEffect(() => {
    if (!exam || !selectedAttempt) return;
    const nextDraft: Record<string, { marks: string; feedback: string }> = {};
    for (const q of exam.questions) {
      if (q.type === 'SAQ') {
        const ans = selectedAttempt.answers.find((a) => a.questionId === q.id);
        nextDraft[q.id] = {
          marks: typeof ans?.marksAwarded === 'number' ? String(ans.marksAwarded) : '',
          feedback: ans?.feedback || '',
        };
      }
    }
    setDraftGrades(nextDraft);
    setToast('');
  }, [selectedId, exam, selectedAttempt]);

  const projectedSaqTotal = useMemo(() => {
    if (!exam) return 0;
    return exam.questions
      .filter((q) => q.type === 'SAQ')
      .reduce((sum, q) => sum + (Number(draftGrades[q.id]?.marks) || 0), 0);
  }, [exam, draftGrades]);

  async function saveGrades() {
    if (!exam || !selectedAttempt) return;
    setSaving(true);
    setError('');
    setToast('');
    try {
      const grades = exam.questions
        .filter((q) => q.type === 'SAQ')
        .map((q) => ({
          questionId: q.id,
          marksAwarded: Number(draftGrades[q.id]?.marks || 0),
          feedback: draftGrades[q.id]?.feedback || '',
        }));

      const res = await fetch(`/api/attempts/${selectedAttempt.id}/grade`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grades }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save grades');
        notify(data.error || 'Failed to save grades.', 'error');
        return;
      }

      setAttempts((prev) =>
        prev.map((a) => (a.id === selectedAttempt.id ? data.attempt : a))
      );
      setToast('Grades saved & total marks updated.');
      notify(`Saved grades for ${selectedAttempt.studentName}.`, 'success');
    } catch {
      setError('Network error while saving grades.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading submissions...
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <p className="text-red-600">{error || 'Exam not found'}</p>
        <Link href="/teacher" className="mt-4 inline-block text-ncit-blue underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const saqQuestions = exam.questions.filter((q) => q.type === 'SAQ');
  const totalExamMarks = exam.questions.reduce((s, q) => s + q.marks, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/teacher/legacy"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-ncit-navy">
              Submissions — {exam.title}
            </h1>
            <p className="text-sm text-slate-500">
              Code: <code className="font-semibold text-ncit-navy">{exam.code}</code> •{' '}
              Pass marks: {exam.passingMarks}/{totalExamMarks}
              {exam.teacherName && (
                <>
                  {' '}• Added by:{' '}
                  <span className="font-semibold text-ncit-navy">
                    {exam.teacherName}
                    {exam.teacherLoginId ? ` (${exam.teacherLoginId})` : ''}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {attempts.length > 0 && (
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <a
              href={`/api/teacher/exams/${exam.id}/export`}
              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-ncit-navy shadow-sm hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-slate-600" />
              {t('exportCsv')}
            </a>
            <a
              href={`/api/teacher/exams/${exam.id}/export?format=detailed`}
              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-ncit-blue px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark"
            >
              <Download className="h-4 w-4" />
              Detailed Q&amp;A CSV
            </a>
          </div>
        )}
      </div>

      {/* Analytics KPI Strip */}
      {attempts.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-500 flex items-center gap-1">
              <BarChart3 className="h-3.5 w-3.5 text-ncit-blue" /> Submitted
            </p>
            <p className="mt-1 text-2xl font-bold text-ncit-navy tabular-nums">
              {analytics.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-500">
              Avg (Graded)
            </p>
            <p className="mt-1 text-2xl font-bold text-ncit-blue tabular-nums">
              {analytics.avgScore !== null ? `${analytics.avgScore}` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-500">
              Highest
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {analytics.highest !== null ? `${analytics.highest}/${totalExamMarks}` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-slate-500">
              Pass Rate
            </p>
            <p className="mt-1 text-2xl font-bold text-ncit-navy tabular-nums">
              {analytics.passRate !== null ? `${analytics.passRate}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-semibold uppercase text-slate-500">
              Pending / Flagged
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              <span className="text-amber-600">{analytics.pending}</span>
              <span className="text-slate-300 mx-1">/</span>
              <span className="text-red-600">{analytics.flagged}</span>
            </p>
          </div>
        </div>
      )}

      {attempts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <UserCheck className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-ncit-navy">No submissions yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Share code <code className="font-bold">{exam.code}</code> with your students to begin.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Student List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student or roll..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {([
                  ['all', 'All'],
                  ['submitted', 'Review'],
                  ['graded', 'Graded'],
                  ['flagged', 'Flagged'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      filter === key
                        ? 'bg-ncit-navy text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredAttempts.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                  No submissions match filter.
                </p>
              ) : (
                filteredAttempts.map((a) => {
                  const isSelected = a.id === selectedId;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-all ${
                        isSelected
                          ? 'border-ncit-blue bg-ncit-blue/5 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-ncit-navy">{a.studentName}</p>
                          {a.studentRoll && (
                            <p className="text-xs text-slate-500">{a.studentRoll}</p>
                          )}
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            a.status === 'graded'
                              ? 'bg-emerald-100 text-emerald-700'
                              : a.status === 'submitted'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {a.status === 'in_progress'
                            ? 'Active'
                            : a.status === 'submitted'
                            ? 'Review'
                            : 'Graded'}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                        <span className="font-semibold tabular-nums">
                          Score: {a.totalScore} / {a.totalMarks}
                        </span>
                        {a.tabSwitchCount > 0 && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-600">
                            <AlertTriangle className="h-3 w-3" />
                            {a.tabSwitchCount} switch{a.tabSwitchCount !== 1 ? 'es' : ''}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Grading Detail Panel */}
          <div className="lg:col-span-8">
            {selectedAttempt && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-xl font-bold text-ncit-navy">
                      {selectedAttempt.studentName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Submitted: {formatDateTime(selectedAttempt.submittedAt)}
                      {selectedAttempt.autoSubmitted && (
                        <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          Auto-submitted (
                          {selectedAttempt.autoSubmitReason === 'tab_limit'
                            ? 'tab limit'
                            : 'timeout'}
                          )
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-ncit-navy tabular-nums">
                      {selectedAttempt.totalScore} / {selectedAttempt.totalMarks}
                    </div>
                    <div className="text-xs text-slate-500">
                      MCQ: {selectedAttempt.mcqScore}/{selectedAttempt.mcqTotal} • SAQ:{' '}
                      {selectedAttempt.saqScore}/{selectedAttempt.saqTotal}
                    </div>
                  </div>
                </div>

                {selectedAttempt.tabSwitchCount > 0 && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Student switched tabs{' '}
                    <strong>{selectedAttempt.tabSwitchCount}</strong> time(s) during the exam
                    (limit: {exam.maxTabSwitches}).
                  </div>
                )}

                {error && (
                  <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </div>
                )}
                {toast && (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    {toast}
                  </div>
                )}

                {selectedAttempt.status === 'in_progress' ? (
                  <div className="flex items-center gap-2 py-8 justify-center text-slate-500 text-sm">
                    <Clock className="h-4 w-4" />
                    Student is still taking this exam.
                  </div>
                ) : (
                  <>
                    {/* MCQ Breakdown */}
                    <div className="space-y-3">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                        MCQ Answers (Auto-Graded)
                      </h3>
                      {exam.questions
                        .filter((q) => q.type === 'MCQ')
                        .map((q, idx) => {
                          const ans = selectedAttempt.answers.find(
                            (a) => a.questionId === q.id
                          );
                          const selectedOpt = q.options?.find(
                            (o) => o.id === ans?.selectedOptionId
                          );
                          const correctOpt = q.options?.find(
                            (o) => o.id === q.correctOptionId
                          );
                          return (
                            <div
                              key={q.id}
                              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm"
                            >
                              <div className="flex justify-between gap-2">
                                <span className="font-medium text-slate-900">
                                  {idx + 1}. {q.prompt}
                                </span>
                                <span
                                  className={`shrink-0 font-bold tabular-nums ${
                                    ans?.isCorrect
                                      ? 'text-emerald-600'
                                      : 'text-red-600'
                                  }`}
                                >
                                  {ans?.marksAwarded ?? 0}/{q.marks}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-600">
                                Student answered:{' '}
                                <span className="font-semibold">
                                  {selectedOpt?.text || 'Not answered'}
                                </span>
                                {!ans?.isCorrect && (
                                  <>
                                    {' '}
                                    • Correct:{' '}
                                    <span className="font-semibold text-emerald-700">
                                      {correctOpt?.text}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                          );
                        })}
                    </div>

                    {/* SAQ Grading */}
                    {saqQuestions.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                            Short Answer Grading
                          </h3>
                          <span className="text-xs font-semibold text-ncit-navy tabular-nums">
                            Projected total:{' '}
                            {Math.round(
                              (selectedAttempt.mcqScore + projectedSaqTotal) * 100
                            ) / 100}{' '}
                            / {selectedAttempt.totalMarks}
                          </span>
                        </div>

                        {saqQuestions.map((q, idx) => {
                          const ans = selectedAttempt.answers.find(
                            (a) => a.questionId === q.id
                          );
                          const draft = draftGrades[q.id] || {
                            marks: '',
                            feedback: '',
                          };
                          return (
                            <div
                              key={q.id}
                              className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3"
                            >
                              <div className="flex justify-between gap-2">
                                <p className="font-semibold text-slate-900 text-sm">
                                  SAQ {idx + 1}. {q.prompt}
                                </p>
                                <span className="shrink-0 text-xs font-bold text-amber-800">
                                  Max {q.marks} marks
                                </span>
                              </div>

                              <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 whitespace-pre-wrap">
                                {ans?.textAnswer?.trim() ? (
                                  ans.textAnswer
                                ) : (
                                  <span className="italic text-slate-400">
                                    No answer submitted
                                  </span>
                                )}
                              </div>

                              {q.modelAnswer && (
                                <p className="text-xs text-slate-600">
                                  <span className="font-semibold text-slate-700">
                                    Model answer:
                                  </span>{' '}
                                  {q.modelAnswer}
                                </p>
                              )}

                              <div className="grid gap-3 sm:grid-cols-12">
                                <div className="sm:col-span-4 space-y-1.5">
                                  <label className="block text-xs font-semibold text-slate-700">
                                    Marks (0–{q.marks})
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={q.marks}
                                    step="0.5"
                                    value={draft.marks}
                                    onChange={(e) =>
                                      setDraftGrades((prev) => ({
                                        ...prev,
                                        [q.id]: { ...draft, marks: e.target.value },
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                                  />
                                  <div className="flex gap-1">
                                    {[
                                      { label: '0', val: 0 },
                                      {
                                        label: '50%',
                                        val: Math.round(q.marks * 0.5 * 2) / 2,
                                      },
                                      { label: 'Full', val: q.marks },
                                    ].map((preset) => (
                                      <button
                                        key={preset.label}
                                        type="button"
                                        onClick={() =>
                                          setDraftGrades((prev) => ({
                                            ...prev,
                                            [q.id]: {
                                              ...draft,
                                              marks: String(preset.val),
                                            },
                                          }))
                                        }
                                        className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                                      >
                                        {preset.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <div className="sm:col-span-8">
                                  <label className="block text-xs font-semibold text-slate-700">
                                    Feedback (optional)
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draft.feedback}
                                    onChange={(e) =>
                                      setDraftGrades((prev) => ({
                                        ...prev,
                                        [q.id]: { ...draft, feedback: e.target.value },
                                      }))
                                    }
                                    placeholder="e.g. Good explanation, mention memory sharing for full credit."
                                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        <div className="flex justify-end pt-2">
                          <button
                            type="button"
                            onClick={saveGrades}
                            disabled={saving}
                            className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark disabled:opacity-60"
                          >
                            {saving ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Save className="h-4 w-4" />
                            )}
                            {t('saveGrades')}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
