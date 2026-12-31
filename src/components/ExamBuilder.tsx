'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Plus,
  Trash2,
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
} from 'lucide-react';
import type { Exam, Question } from '@/lib/types';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';

interface ExamBuilderProps {
  mode: 'create' | 'edit';
  initialExam?: Exam;
}

function makeTempId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function newMcq(): Question {
  const opt1 = makeTempId('opt');
  return {
    id: makeTempId('q_mcq'),
    type: 'MCQ',
    prompt: '',
    marks: 2,
    options: [
      { id: opt1, text: '' },
      { id: makeTempId('opt'), text: '' },
      { id: makeTempId('opt'), text: '' },
      { id: makeTempId('opt'), text: '' },
    ],
    correctOptionId: opt1,
  };
}

function newSaq(): Question {
  return {
    id: makeTempId('q_saq'),
    type: 'SAQ',
    prompt: '',
    marks: 5,
    modelAnswer: '',
  };
}

export function ExamBuilder({ mode, initialExam }: ExamBuilderProps) {
  const router = useRouter();
  const { notify } = useToast();
  const [title, setTitle] = useState(initialExam?.title || '');
  const [subject, setSubject] = useState(initialExam?.subject || '');
  const [description, setDescription] = useState(initialExam?.description || '');
  const [durationMinutes, setDurationMinutes] = useState(
    initialExam?.durationMinutes ?? 30
  );
  const [passingMarks, setPassingMarks] = useState(initialExam?.passingMarks ?? 4);
  const [shuffleQuestions, setShuffleQuestions] = useState(
    initialExam?.shuffleQuestions ?? true
  );
  const [shuffleOptions, setShuffleOptions] = useState(
    initialExam?.shuffleOptions ?? true
  );
  const [maxTabSwitches, setMaxTabSwitches] = useState(
    initialExam?.maxTabSwitches ?? 3
  );
  const [autoSubmitOnTabLimit, setAutoSubmitOnTabLimit] = useState(
    Boolean(initialExam?.autoSubmitOnTabLimit)
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [isPublished, setIsPublished] = useState(
    initialExam?.isPublished ?? true
  );
  const [questions, setQuestions] = useState<Question[]>(
    initialExam?.questions?.length ? initialExam.questions : [newMcq()]
  );

  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingPaper, setDeletingPaper] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const mcqCount = questions.filter((q) => q.type === 'MCQ').length;
  const saqCount = questions.filter((q) => q.type === 'SAQ').length;

  function updateQuestion(idx: number, patch: Partial<Question>) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  }

  function removeQuestion(idx: number) {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  }

  function moveQuestion(idx: number, dir: -1 | 1) {
    setQuestions((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  }

  function addOption(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || !q.options || q.options.length >= 6) return q;
        return {
          ...q,
          options: [...q.options, { id: makeTempId('opt'), text: '' }],
        };
      })
    );
  }

  function updateOption(qIdx: number, optIdx: number, text: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || !q.options) return q;
        return {
          ...q,
          options: q.options.map((o, j) => (j === optIdx ? { ...o, text } : o)),
        };
      })
    );
  }

  function removeOption(qIdx: number, optIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || !q.options || q.options.length <= 2) return q;
        const removed = q.options[optIdx];
        const nextOpts = q.options.filter((_, j) => j !== optIdx);
        return {
          ...q,
          options: nextOpts,
          correctOptionId:
            q.correctOptionId === removed.id ? nextOpts[0].id : q.correctOptionId,
        };
      })
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!title.trim() || !subject.trim()) {
      setError('Please enter both an exam title and subject.');
      return;
    }

    if (questions.length === 0) {
      setError('Add at least one question.');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setError(`Question #${i + 1} is missing its prompt text.`);
        return;
      }
      if (q.type === 'MCQ') {
        const validOpts = (q.options || []).filter((o) => o.text.trim());
        if (validOpts.length < 2) {
          setError(`Question #${i + 1} (MCQ) needs at least 2 filled options.`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const payload = {
        title,
        subject,
        description,
        durationMinutes: Number(durationMinutes),
        passingMarks: Number(passingMarks),
        shuffleQuestions,
        shuffleOptions,
        maxTabSwitches: Number(maxTabSwitches),
        autoSubmitOnTabLimit,
        isPublished,
        questions,
      };

      const url =
        mode === 'create'
          ? '/api/teacher/exams'
          : `/api/teacher/exams/${initialExam?.id}`;
      const method = mode === 'create' ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save exam.');
        return;
      }

      if (mode === 'create') {
        notify(`Exam created! Code: ${data.exam.code}`, 'success');
        router.push('/teacher/legacy');
        router.refresh();
      } else {
        setSuccess('Exam saved successfully.');
        notify('Exam changes saved.', 'success');
        router.refresh();
      }
    } catch {
      setError('Network error while saving exam.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-4xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            href="/teacher/legacy"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-ncit-navy break-words">
              {mode === 'create' ? 'Create New Exam' : `Edit Exam (${initialExam?.code})`}
            </h1>
            <p className="text-sm text-slate-500">
              {questions.length} question{questions.length !== 1 ? 's' : ''} ({mcqCount} MCQ, {saqCount} SAQ) • Total{' '}
              <span className="font-semibold text-ncit-navy">{totalMarks} marks</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {mode === 'edit' && initialExam?.code && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    `${window.location.origin}/exam/${initialExam.code}`
                  );
                  setCopiedCode(true);
                  notify(`Copied join link for ${initialExam.code}`, 'success');
                  setTimeout(() => setCopiedCode(false), 2000);
                } catch {
                  notify('Could not copy link automatically.', 'error');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ncit-blue/30 bg-ncit-blue/5 px-3.5 py-2.5 text-sm font-semibold text-ncit-blue hover:bg-ncit-blue/10"
            >
              {copiedCode ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              Copy Link
            </button>
          )}
          {mode === 'edit' && initialExam?.id && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {mode === 'create' ? 'Create Exam' : 'Save Changes'}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Exam Metadata */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <h2 className="text-base font-bold text-ncit-navy">Exam Details &amp; Settings</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Exam Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Data Structures Midterm"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Subject / Course Code *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. CMP211"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Instructions / Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional instructions shown to students before starting..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Duration (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={360}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Passing Marks (of {totalMarks})
            </label>
            <input
              type="number"
              min={0}
              max={totalMarks}
              value={passingMarks}
              onChange={(e) => setPassingMarks(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Max Tab-Switch Warnings
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={maxTabSwitches}
              onChange={(e) => setMaxTabSwitches(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-ncit-blue focus:ring-ncit-blue"
            />
            <span className="text-slate-700">Shuffle question order</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-ncit-blue focus:ring-ncit-blue"
            />
            <span className="text-slate-700">Shuffle MCQ option order</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSubmitOnTabLimit}
              onChange={(e) => setAutoSubmitOnTabLimit(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-600"
            />
            <span className="text-slate-700">
              Auto-submit on tab-switch limit
            </span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span className="font-medium text-slate-800">
              Publish exam (allow students to join)
            </span>
          </label>
        </div>
      </section>

      {/* Questions */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-ncit-navy">Questions</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setQuestions((prev) => [...prev, newMcq()])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ncit-blue/30 bg-ncit-blue/5 px-3 py-1.5 text-sm font-semibold text-ncit-blue hover:bg-ncit-blue/10"
            >
              <Plus className="h-4 w-4" />
              Add MCQ
            </button>
            <button
              type="button"
              onClick={() => setQuestions((prev) => [...prev, newSaq()])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Plus className="h-4 w-4" />
              Add SAQ
            </button>
          </div>
        </div>

        {questions.map((q, qIdx) => (
          <div
            key={q.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-500">Q{qIdx + 1}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    q.type === 'MCQ'
                      ? 'bg-ncit-blue/10 text-ncit-blue'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {q.type === 'MCQ' ? 'Multiple Choice' : 'Short Answer'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  Marks:
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={q.marks}
                    onChange={(e) =>
                      updateQuestion(qIdx, { marks: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-16 rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => moveQuestion(qIdx, -1)}
                  disabled={qIdx === 0}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveQuestion(qIdx, 1)}
                  disabled={qIdx === questions.length - 1}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeQuestion(qIdx)}
                  className="rounded-md p-1.5 text-red-500 hover:bg-red-50"
                  title="Delete question"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div>
              <textarea
                rows={2}
                required
                value={q.prompt}
                onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                placeholder={`Enter ${q.type} question prompt...`}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
              />
            </div>

            {q.type === 'MCQ' && q.options && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Options (select the radio button for the correct answer):
                </p>
                {q.options.map((opt, optIdx) => (
                  <div key={opt.id} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct_${q.id}`}
                      checked={q.correctOptionId === opt.id}
                      onChange={() =>
                        updateQuestion(qIdx, { correctOptionId: opt.id })
                      }
                      className="h-4 w-4 text-emerald-600 focus:ring-emerald-600"
                      title="Mark as correct option"
                    />
                    <input
                      type="text"
                      value={opt.text}
                      onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                      placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                    />
                    {q.options && q.options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeOption(qIdx, optIdx)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500"
                        title="Remove option"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {q.options.length < 6 && (
                  <button
                    type="button"
                    onClick={() => addOption(qIdx)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-ncit-blue hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add another option
                  </button>
                )}
              </div>
            )}

            {q.type === 'SAQ' && (
              <div>
                <label className="block text-xs font-medium text-slate-500">
                  Model Answer / Grading Rubric (visible only to teacher):
                </label>
                <textarea
                  rows={2}
                  value={q.modelAnswer || ''}
                  onChange={(e) =>
                    updateQuestion(qIdx, { modelAnswer: e.target.value })
                  }
                  placeholder="Optional reference answer to assist when grading student responses..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-ncit-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                />
              </div>
            )}
          </div>
        ))}
      </section>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Question Paper?"
        description={
          initialExam
            ? `Delete "${initialExam.title}" (${initialExam.code}) and all its student submissions permanently?`
            : ''
        }
        confirmLabel="Delete Paper"
        tone="danger"
        loading={deletingPaper}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          if (!initialExam) return;
          setDeletingPaper(true);
          try {
            const res = await fetch(`/api/teacher/exams/${initialExam.id}`, {
              method: 'DELETE',
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              notify(data.error || 'Could not delete exam.', 'error');
              return;
            }
            notify(`Deleted "${initialExam.title}".`, 'info');
            router.push('/teacher/legacy');
            router.refresh();
          } finally {
            setDeletingPaper(false);
          }
        }}
      />
    </form>
  );
}
