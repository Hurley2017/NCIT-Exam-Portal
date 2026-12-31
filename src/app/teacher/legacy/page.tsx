'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  Users,
  Edit3,
  ExternalLink,
  Loader2,
  Download,
  UserCheck,
  Search,
  Clock,
  Trash2,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';

interface LegacyExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  teacherId: string;
  teacherName?: string;
  teacherLoginId?: string;
  durationMinutes: number;
  isPublished: boolean;
  totalMarks: number;
  mcqCount?: number;
  saqCount?: number;
  submissionCount: number;
  pendingGradeCount?: number;
}

export default function LegacyQuickExamsPage() {
  const { notify } = useToast();
  const [exams, setExams] = useState<LegacyExam[]>([]);
  const [viewerRole, setViewerRole] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<LegacyExam | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetch('/api/teacher/exams', { cache: 'no-store' })
      .then((r) => {
        if (r.status === 401 || r.status === 403) {
          window.location.replace('/login?role=teacher');
          return null;
        }
        return r.ok ? r.json() : { exams: [] };
      })
      .then((d) => {
        if (!d) return;
        setExams(d.exams || []);
        setViewerRole(d.viewerRole || '');
      })
      .finally(() => setLoading(false));
  }, []);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/teacher/exams/${pendingDelete.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || 'Could not delete question paper.', 'error');
        return;
      }
      setExams((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      notify(`Deleted "${pendingDelete.title}".`, 'info');
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        (e.teacherName || '').toLowerCase().includes(q) ||
        (e.teacherLoginId || '').toLowerCase().includes(q)
    );
  }, [exams, search]);

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ncit-navy">
            Quick Exams (Join-Code Mode)
          </h1>
          <p className="text-sm text-slate-600">
            {viewerRole === 'admin'
              ? 'Full admin view — showing all standalone exams created by every teacher, with creator attribution.'
              : 'Your standalone join-code exams. You can edit, delete, grade, and export detailed question-by-question inputs for exams you created.'}
          </p>
        </div>
        <Link
          href="/teacher/exams/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
        >
          <Plus className="h-4 w-4" /> New Quick Exam
        </Link>
      </div>
      <AdminNav />

      {exams.length > 0 && (
        <div className="mb-4 relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              viewerRole === 'admin'
                ? 'Filter by exam title, code, subject, or teacher name...'
                : 'Filter by exam title, code, or subject...'
            }
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
          />
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" /> Loading...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          {exams.length === 0
            ? 'No quick exams created yet. Click "New Quick Exam" to create one.'
            : 'No exams match your search.'}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((e) => (
            <div
              key={e.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-ncit-blue/30 transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-ncit-blue/10 px-2 py-0.5 font-mono text-xs font-bold text-ncit-blue">
                    {e.code}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {e.subject}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      e.isPublished
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {e.isPublished ? 'Published' : 'Draft'}
                  </span>
                  {(e.pendingGradeCount ?? 0) > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      {e.pendingGradeCount} Pending Review
                    </span>
                  )}
                </div>

                <h2 className="text-lg font-bold text-ncit-navy">{e.title}</h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-ncit-navy bg-slate-100 rounded-md px-2 py-0.5">
                    <UserCheck className="h-3.5 w-3.5 text-ncit-blue shrink-0" />
                    Added by: {e.teacherName || 'Unknown Teacher'}
                    {e.teacherLoginId ? (
                      <span className="font-mono text-[10px] text-slate-500 ml-0.5">
                        ({e.teacherLoginId})
                      </span>
                    ) : null}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {e.durationMinutes} min
                  </span>
                  <span>
                    {e.totalMarks} marks • {e.mcqCount ?? 0} MCQ / {e.saqCount ?? 0} SAQ
                  </span>
                  <span>{e.submissionCount} submission(s)</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Link
                  href={`/teacher/exams/${e.id}/submissions`}
                  className="inline-flex items-center gap-1 rounded-lg bg-ncit-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-ncit-navy/90"
                >
                  <Users className="h-3.5 w-3.5" /> Submissions
                </Link>
                {e.submissionCount > 0 && (
                  <a
                    href={`/api/teacher/exams/${e.id}/export?format=detailed`}
                    className="inline-flex items-center gap-1 rounded-lg border border-ncit-blue/30 bg-ncit-blue/5 px-3 py-1.5 text-xs font-semibold text-ncit-blue hover:bg-ncit-blue/10"
                    title="Export question-by-question student inputs as CSV"
                  >
                    <Download className="h-3.5 w-3.5" /> Q&amp;A CSV
                  </a>
                )}
                <Link
                  href={`/teacher/exams/${e.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Link>
                <Link
                  href={`/exam/${e.code}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open
                </Link>
                <button
                  type="button"
                  onClick={() => setPendingDelete(e)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  title="Delete question paper"
                  aria-label={`Delete ${e.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Question Paper?"
        description={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.title}" (${pendingDelete.code})? All student submissions for this exam will also be permanently removed.`
            : ''
        }
        confirmLabel="Delete Paper"
        tone="danger"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
