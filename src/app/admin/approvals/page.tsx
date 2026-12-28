'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  Search,
  AlertTriangle,
  FileText,
  Paperclip,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { formatDateTime } from '@/lib/utils';
import type { PracticalSubmission, TheoryAttempt } from '@/lib/ems-types';

export default function AdminApprovalsPage() {
  const { notify } = useToast();
  const { t } = useLanguage();
  const [theory, setTheory] = useState<TheoryAttempt[]>([]);
  const [practical, setPractical] = useState<PracticalSubmission[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'theory' | 'practical'>('theory');
  const [courseFilter, setCourseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // inline mark/remark drafts keyed by record id
  const [drafts, setDrafts] = useState<Record<string, { marks: string; remarks: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (courseFilter) qs.set('courseId', courseFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await fetch(`/api/admin/approvals?${qs.toString()}`);
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/login?role=teacher';
        return;
      }
      const data = await res.json();
      setTheory(data.theory || []);
      setPractical(data.practical || []);
      setCourses(data.courses || []);

      const initDrafts: Record<string, { marks: string; remarks: string }> = {};
      for (const t of data.theory || []) {
        initDrafts[t.id] = {
          marks: String(t.approvedMarks ?? t.obtainedMarks),
          remarks: t.adminRemarks || '',
        };
      }
      for (const p of data.practical || []) {
        initDrafts[p.id] = {
          marks: p.obtainedMarks !== undefined ? String(p.obtainedMarks) : '',
          remarks: p.adminRemarks || '',
        };
      }
      setDrafts(initDrafts);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseFilter, statusFilter]);

  const filteredTheory = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return theory;
    return theory.filter(
      (t) =>
        (t.studentName || '').toLowerCase().includes(q) ||
        (t.enrollmentNumber || '').toLowerCase().includes(q) ||
        (t.subjectCode || '').toLowerCase().includes(q)
    );
  }, [theory, search]);

  const filteredPractical = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return practical;
    return practical.filter(
      (p) =>
        (p.studentName || '').toLowerCase().includes(q) ||
        (p.enrollmentNumber || '').toLowerCase().includes(q) ||
        (p.subjectCode || '').toLowerCase().includes(q)
    );
  }, [practical, search]);

  async function approveTheory(t: TheoryAttempt) {
    const d = drafts[t.id] || { marks: String(t.obtainedMarks), remarks: '' };
    setSavingId(t.id);
    try {
      const res = await fetch(`/api/admin/approvals/theory/${t.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvedMarks: Number(d.marks),
          adminRemarks: d.remarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not approve theory attempt.', 'error');
        return;
      }
      setTheory((prev) =>
        prev.map((row) =>
          row.id === t.id
            ? {
                ...row,
                status: 'approved',
                approvedMarks: data.attempt.approvedMarks,
                adminRemarks: data.attempt.adminRemarks,
                approvedAt: data.attempt.approvedAt,
              }
            : row
        )
      );
      notify(`Approved Theory marks for ${t.enrollmentNumber}.`, 'success');
    } finally {
      setSavingId(null);
    }
  }

  async function approvePractical(p: PracticalSubmission) {
    const d = drafts[p.id] || { marks: '', remarks: '' };
    if (d.marks === '') {
      notify('Enter practical marks before approving.', 'error');
      return;
    }
    setSavingId(p.id);
    try {
      const res = await fetch(`/api/admin/approvals/practical/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          obtainedMarks: Number(d.marks),
          adminRemarks: d.remarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not approve practical submission.', 'error');
        return;
      }
      setPractical((prev) =>
        prev.map((row) =>
          row.id === p.id
            ? {
                ...row,
                status: 'approved',
                obtainedMarks: data.submission.obtainedMarks,
                adminRemarks: data.submission.adminRemarks,
                approvedAt: data.submission.approvedAt,
              }
            : row
        )
      );
      notify(`Approved Practical marks for ${p.enrollmentNumber}.`, 'success');
    } finally {
      setSavingId(null);
    }
  }

  const pendingTheory = theory.filter((t) => t.status === 'submitted').length;
  const pendingPractical = practical.filter((p) => p.status === 'submitted').length;

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy">
            {t('approvalsTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('approvalsSub')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <a
            href={`/api/admin/approvals/export?${new URLSearchParams({
              ...(courseFilter ? { courseId: courseFilter } : {}),
              ...(statusFilter ? { status: statusFilter } : {}),
            }).toString()}`}
            className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-ncit-navy shadow-sm hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-600" />
            {t('exportCsvMarksheet')}
          </a>
          <a
            href={`/api/admin/approvals/export?${new URLSearchParams({
              format: 'detailed',
              ...(courseFilter ? { courseId: courseFilter } : {}),
              ...(statusFilter ? { status: statusFilter } : {}),
            }).toString()}`}
            className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-ncit-blue px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark"
          >
            <Download className="h-4 w-4" />
            Detailed Q&amp;A CSV
          </a>
        </div>
      </div>

      <AdminNav />

      {/* Filters */}
      <div className="mb-5 flex flex-col sm:flex-row flex-wrap gap-3">
        <div className="flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('theory')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold ${
              tab === 'theory' ? 'bg-white text-ncit-blue shadow-sm' : 'text-slate-600'
            }`}
          >
            <FileText className="h-4 w-4" />
            Theory ({pendingTheory} pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('practical')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold ${
              tab === 'practical' ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Paperclip className="h-4 w-4" />
            Practical ({pendingPractical} pending)
          </button>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search enrollment #, name, subject..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('allCourses')}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('allStatus')}</option>
          <option value="submitted">{t('pendingApproval')}</option>
          <option value="approved">{t('approved')}</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading submissions...
        </div>
      ) : tab === 'theory' ? (
        filteredTheory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            No Theory MCQ submissions yet.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTheory.map((item) => {
              const d = drafts[item.id] || { marks: String(item.obtainedMarks), remarks: '' };
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-ncit-navy">
                          {item.enrollmentNumber}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {item.studentName}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {item.courseCode} • {item.subjectCode}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            item.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.status === 'approved' ? t('approvedAndPublished') : t('pendingApproval')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Submitted: {formatDateTime(item.submittedAt)} • {t('correctAnswers')}:{' '}
                        <strong className="text-emerald-700">{item.correctCount}</strong> • {t('wrongAnswers')}:{' '}
                        <strong className="text-red-600">{item.wrongCount}</strong> • {t('unanswered')}:{' '}
                        {item.unansweredCount}
                        {item.tabSwitchCount > 0 && (
                          <span className="ml-2 inline-flex items-center gap-1 text-red-600 font-semibold">
                            <AlertTriangle className="h-3 w-3" /> {item.tabSwitchCount} tab switch(es)
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-extrabold text-ncit-navy tabular-nums">
                        Raw: {item.obtainedMarks} / {item.totalMarks}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-12 items-end border-t border-slate-100 pt-3">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Final Marks (0–{item.totalMarks})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={item.totalMarks}
                        step="0.5"
                        value={d.marks}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...d, marks: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        {t('adminRemarksLabel')}
                      </label>
                      <input
                        type="text"
                        value={d.remarks}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...d, remarks: e.target.value },
                          }))
                        }
                        placeholder="Optional approval remark..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() => approveTheory(item)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {savingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {item.status === 'approved' ? t('updateMarks') : t('approveAndPublish')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredPractical.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No Practical answer sheet submissions yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPractical.map((p) => {
            const d = drafts[p.id] || { marks: '', remarks: '' };
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-amber-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-ncit-navy">
                        {p.enrollmentNumber}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {p.studentName}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {p.courseCode} • {p.subjectCode}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          p.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status === 'approved' ? 'Approved & Published' : 'Pending Review'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Uploaded: {formatDateTime(p.uploadedAt)}
                      {p.fileSize ? ` • ${(p.fileSize / 1024).toFixed(0)} KB` : ''}
                    </p>
                  </div>

                  {p.filePurgedAt || !p.filePathname ? (
                    <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-500">
                      File auto-deleted (&gt;6 months)
                    </span>
                  ) : (
                    <a
                      href={`/api/files/submission/${p.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-ncit-blue/30 bg-ncit-blue/5 px-3.5 py-1.5 text-xs font-semibold text-ncit-blue hover:bg-ncit-blue/10"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {p.fileName || 'Download Answer Sheet'}
                    </a>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-12 items-end border-t border-slate-100 pt-3">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Marks (0–{p.maxMarks})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={p.maxMarks}
                      step="0.5"
                      value={d.marks}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...d, marks: e.target.value },
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Remarks (visible to student after approval)
                    </label>
                    <input
                      type="text"
                      value={d.remarks}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...d, remarks: e.target.value },
                        }))
                      }
                      placeholder="Optional evaluation remark..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      disabled={savingId === p.id}
                      onClick={() => approvePractical(p)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {savingId === p.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {p.status === 'approved' ? t('updateMarks') : t('approveAndPublish')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
