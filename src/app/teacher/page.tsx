'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  Copy,
  Check,
  Edit3,
  Users,
  Trash2,
  Clock,
  FileText,
  AlertCircle,
  Loader2,
  ExternalLink,
  Search,
  CopyPlus,
  Link2,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useLanguage } from '@/components/LanguageProvider';

interface TeacherExamRow {
  id: string;
  code: string;
  title: string;
  subject: string;
  durationMinutes: number;
  isPublished: boolean;
  totalMarks: number;
  mcqCount: number;
  saqCount: number;
  submissionCount: number;
  pendingGradeCount: number;
}

export default function TeacherDashboardPage() {
  const { notify } = useToast();
  const { t } = useLanguage();
  const [exams, setExams] = useState<TeacherExamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [pendingDelete, setPendingDelete] = useState<TeacherExamRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  async function loadExams() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/teacher/exams');
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/login?role=teacher';
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load exams');
        return;
      }
      setExams(data.exams || []);
    } catch {
      setError('Network error while loading exams.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExams();
  }, []);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((e) => {
      if (statusFilter === 'published' && !e.isPublished) return false;
      if (statusFilter === 'draft' && e.isPublished) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q)
      );
    });
  }, [exams, search, statusFilter]);

  async function copyCode(exam: TeacherExamRow) {
    try {
      await navigator.clipboard.writeText(exam.code);
      setCopiedId(`code_${exam.id}`);
      notify(`Copied code ${exam.code}`, 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify('Unable to access clipboard.', 'error');
    }
  }

  async function copyLink(exam: TeacherExamRow) {
    const url = `${window.location.origin}/exam/${exam.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(`link_${exam.id}`);
      notify(`Copied join link for ${exam.code}`, 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify('Unable to access clipboard.', 'error');
    }
  }

  async function togglePublish(exam: TeacherExamRow) {
    const nextState = !exam.isPublished;
    const res = await fetch(`/api/teacher/exams/${exam.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPublished: nextState }),
    });
    if (res.ok) {
      setExams((prev) =>
        prev.map((e) =>
          e.id === exam.id ? { ...e, isPublished: nextState } : e
        )
      );
      notify(
        nextState
          ? `"${exam.title}" is now published.`
          : `"${exam.title}" moved to draft.`,
        'success'
      );
    } else {
      notify('Failed to update publish status.', 'error');
    }
  }

  async function handleDuplicate(exam: TeacherExamRow) {
    setDuplicatingId(exam.id);
    try {
      const res = await fetch(`/api/teacher/exams/${exam.id}/duplicate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not duplicate exam.', 'error');
        return;
      }
      notify(`Duplicated as draft (${data.exam.code}).`, 'success');
      await loadExams();
    } catch {
      notify('Network error while duplicating exam.', 'error');
    } finally {
      setDuplicatingId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/teacher/exams/${pendingDelete.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setExams((prev) => prev.filter((e) => e.id !== pendingDelete.id));
        notify(`Deleted "${pendingDelete.title}".`, 'info');
        setPendingDelete(null);
      } else {
        notify('Could not delete exam.', 'error');
      }
    } finally {
      setDeleting(false);
    }
  }

  const totalSubmissions = exams.reduce((s, e) => s + e.submissionCount, 0);
  const totalPending = exams.reduce((s, e) => s + e.pendingGradeCount, 0);
  const publishedCount = exams.filter((e) => e.isPublished).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ncit-navy sm:text-3xl">
            {t('teacherDashTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('teacherDashSub')}
          </p>
        </div>

        <Link
          href="/teacher/exams/new"
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-ncit-blue px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors"
        >
          <Plus className="h-4 w-4" />
          {t('createNewExam')}
        </Link>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('publishedExams')}
          </p>
          <p className="mt-2 text-3xl font-bold text-ncit-navy tabular-nums">
            {publishedCount}{' '}
            <span className="text-base font-normal text-slate-400">
              / {exams.length}
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('totalSubmissions')}
          </p>
          <p className="mt-2 text-3xl font-bold text-ncit-blue tabular-nums">
            {totalSubmissions}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('pendingSaqReview')}
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-600 tabular-nums">
            {totalPending}
          </p>
        </div>
      </div>

      {/* Search & Filter */}
      {exams.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchExamsPlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3.5 text-sm text-slate-900 focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
            {(['all', 'published', 'draft'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  statusFilter === tab
                    ? 'bg-ncit-navy text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t(tab)}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Exams list */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading exams...
        </div>
      ) : exams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-ncit-navy">
            No exams created yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Create your first MCQ &amp; SAQ exam to get a shareable exam code.
          </p>
          <Link
            href="/teacher/exams/new"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
          >
            <Plus className="h-4 w-4" />
            Create Exam
          </Link>
        </div>
      ) : filteredExams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No exams match your current search or filter.
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredExams.map((exam) => (
            <div
              key={exam.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {exam.subject}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePublish(exam)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        exam.isPublished
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                      }`}
                      title="Click to toggle publish status"
                    >
                      {exam.isPublished ? 'Published' : 'Draft'}
                    </button>
                    {exam.pendingGradeCount > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        {exam.pendingGradeCount} to grade
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-bold text-ncit-navy">{exam.title}</h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {exam.durationMinutes} min
                    </span>
                    <span>
                      {exam.mcqCount} MCQ • {exam.saqCount} SAQ
                    </span>
                    <span>{exam.totalMarks} total marks</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {exam.submissionCount} submission
                      {exam.submissionCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>

                {/* Join Code Pill */}
                <div className="flex flex-col items-start sm:items-end gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {t('studentExamCode')}
                  </span>
                  <div className="flex items-center gap-1.5 rounded-xl border border-ncit-blue/20 bg-ncit-blue/5 px-3 py-1.5">
                    <code className="text-sm font-bold tracking-wider text-ncit-navy">
                      {exam.code}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyCode(exam)}
                      className="rounded-md p-1 text-ncit-blue hover:bg-ncit-blue/10"
                      title="Copy exam code"
                      aria-label={`Copy code ${exam.code}`}
                    >
                      {copiedId === `code_${exam.id}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyLink(exam)}
                      className="rounded-md p-1 text-ncit-blue hover:bg-ncit-blue/10"
                      title="Copy direct join link"
                      aria-label={`Copy link for ${exam.code}`}
                    >
                      {copiedId === `link_${exam.id}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/teacher/exams/${exam.id}/submissions`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-ncit-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-ncit-navy/90"
                  >
                    <Users className="h-3.5 w-3.5" />
                    {t('submissionsGrading')}
                  </Link>
                  <Link
                    href={`/teacher/exams/${exam.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {t('edit')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(exam)}
                    disabled={duplicatingId === exam.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {duplicatingId === exam.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CopyPlus className="h-3.5 w-3.5" />
                    )}
                    {t('duplicate')}
                  </button>
                  {exam.isPublished && (
                    <Link
                      href={`/exam/${exam.code}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t('preview')}
                    </Link>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPendingDelete(exam)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('deleteLabel')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Exam?"
        description={
          <>
            Are you sure you want to permanently delete{' '}
            <strong className="text-slate-900">{pendingDelete?.title}</strong> (
            <code>{pendingDelete?.code}</code>)? All{' '}
            <strong>{pendingDelete?.submissionCount ?? 0}</strong> student
            submission(s) will also be removed.
          </>
        }
        confirmLabel="Delete Exam"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
