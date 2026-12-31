'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Calendar,
  Clock,
  FileQuestion,
  Paperclip,
  Trash2,
  Edit3,
  Loader2,
  X,
  ArrowRight,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';
import type { Course, Subject, SubjectExamMode } from '@/lib/ems-types';

export default function AdminCourseSubjectsPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = use(params);
  const { notify } = useToast();
  const { t } = useLanguage();

  const [course, setCourse] = useState<Course | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Subject | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [examMode, setExamMode] = useState<SubjectExamMode>('both');
  const [totalMarks, setTotalMarks] = useState(20);
  const [passingMarks, setPassingMarks] = useState(8);
  const [practicalMaxMarks, setPracticalMaxMarks] = useState(25);
  const [practicalInstructions, setPracticalInstructions] = useState('');
  const [overrideExamDate, setOverrideExamDate] = useState('');
  const [overrideStartTime, setOverrideStartTime] = useState('');
  const [overrideDurationMinutes, setOverrideDurationMinutes] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/courses/${courseId}`);
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/login?role=teacher';
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setCourse(data.course);
        setSubjects(data.subjects || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  function openCreate() {
    setEditing(null);
    setCode('');
    setName('');
    setExamMode('both');
    setTotalMarks(20);
    setPassingMarks(8);
    setPracticalMaxMarks(25);
    setPracticalInstructions('');
    setOverrideExamDate('');
    setOverrideStartTime('');
    setOverrideDurationMinutes('');
    setShowForm(true);
  }

  function openEdit(s: Subject) {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setExamMode(s.examMode ?? 'both');
    setTotalMarks(s.totalMarks);
    setPassingMarks(s.passingMarks);
    setPracticalMaxMarks(s.practicalMaxMarks);
    setPracticalInstructions(s.practicalInstructions || '');
    setOverrideExamDate(s.overrideExamDate || '');
    setOverrideStartTime(s.overrideStartTime || '');
    setOverrideDurationMinutes(
      s.overrideDurationMinutes ? String(s.overrideDurationMinutes) : ''
    );
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/admin/subjects/${editing.id}`
        : `/api/admin/courses/${courseId}/subjects`;
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          name,
          examMode,
          totalMarks: Number(totalMarks),
          passingMarks: Number(passingMarks),
          practicalMaxMarks: Number(practicalMaxMarks),
          practicalInstructions,
          overrideExamDate: overrideExamDate || null,
          overrideStartTime: overrideStartTime || null,
          overrideDurationMinutes: overrideDurationMinutes
            ? Number(overrideDurationMinutes)
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not save subject.', 'error');
        return;
      }
      notify(editing ? 'Subject updated.' : 'Subject added.', 'success');
      setShowForm(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const res = await fetch(`/api/admin/subjects/${pendingDelete.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setSubjects((prev) => prev.filter((s) => s.id !== pendingDelete.id));
      notify(`Deleted subject "${pendingDelete.name}".`, 'info');
      setPendingDelete(null);
    } else {
      const errData = await res.json().catch(() => ({}));
      notify(errData.error || 'Failed to delete subject.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading subjects...
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <p className="text-red-600">Course not found.</p>
        <Link href="/admin" className="mt-4 inline-block text-ncit-blue underline">
          Back to Courses
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link
            href="/admin"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <p className="font-mono text-xs font-bold text-ncit-blue">{course.code}</p>
            <h1 className="text-xl sm:text-2xl font-bold text-ncit-navy">{course.name}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Default schedule: {course.examDate || 'Not set'} {course.startTime || ''} •{' '}
              {course.durationMinutes} min
              {course.createdByName ? ` • Added by: ${course.createdByName}` : ''}
            </p>
          </div>
        </div>
        {course.canEdit !== false ? (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-ncit-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
          >
            <Plus className="h-4 w-4" />
            {t('addSubject')}
          </button>
        ) : (
          <span className="inline-flex items-center rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
            Read-Only — Managed by {course.createdByName || 'owner'} / Admin
          </span>
        )}
      </div>

      <AdminNav />

      {showForm && (
        <form
          onSubmit={handleSave}
          className="mb-6 rounded-2xl border border-ncit-blue/30 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-ncit-navy">
              {editing ? `Edit Subject (${editing.code})` : 'Add Subject'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Subject Code *
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. DCA-103"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Subject Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Database Fundamentals"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Exam Type / Paper Mode *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { value: 'theory', label: 'Theory Only' },
                { value: 'practical', label: 'Practical Only' },
                { value: 'both', label: 'Both (Theory & Practical)' },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setExamMode(opt.value)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    examMode === opt.value
                      ? 'border-ncit-blue bg-ncit-blue/10 text-ncit-blue'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Theory Total Marks
              </label>
              <input
                type="number"
                min={1}
                value={totalMarks}
                onChange={(e) => setTotalMarks(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Passing Marks
              </label>
              <input
                type="number"
                min={0}
                value={passingMarks}
                onChange={(e) => setPassingMarks(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Practical Max Marks
              </label>
              <input
                type="number"
                min={0}
                value={practicalMaxMarks}
                onChange={(e) => setPracticalMaxMarks(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Practical Instructions (shown on student upload page)
            </label>
            <textarea
              rows={2}
              value={practicalInstructions}
              onChange={(e) => setPracticalInstructions(e.target.value)}
              placeholder="Optional instructions for practical exam file submissions..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
            <p className="text-xs font-bold text-amber-900">
              {t('overrideSectionTitle')}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Override Exam Date
                </label>
                <input
                  type="date"
                  value={overrideExamDate}
                  onChange={(e) => setOverrideExamDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Override Start Time (IST)
                </label>
                <input
                  type="time"
                  value={overrideStartTime}
                  onChange={(e) => setOverrideStartTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Override Duration (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={overrideDurationMinutes}
                  onChange={(e) => setOverrideDurationMinutes(e.target.value)}
                  placeholder={`Course default (${course.durationMinutes})`}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Save Subject' : 'Add Subject'}
            </button>
          </div>
        </form>
      )}

      {subjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="font-semibold text-ncit-navy">No subjects added yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Add subjects under {course.code} to build isolated MCQ and Practical question banks.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {subjects.map((s) => {
            const hasOverride = Boolean(
              s.overrideExamDate || s.overrideStartTime || s.overrideDurationMinutes
            );
            return (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:shadow-sm transition-shadow"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                      {s.code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        s.examMode === 'theory'
                          ? 'bg-sky-100 text-sky-800'
                          : s.examMode === 'practical'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {s.examMode === 'theory'
                        ? 'Theory Only'
                        : s.examMode === 'practical'
                        ? 'Practical Only'
                        : 'Theory + Practical'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        hasOverride
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-50 text-ncit-blue'
                      }`}
                    >
                      {hasOverride ? t('customScheduleOverride') : t('inheritsCourseSchedule')}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-ncit-navy">{s.name}</h3>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    {s.examMode !== 'practical' && (
                      <span className="inline-flex items-center gap-1">
                        <FileQuestion className="h-3.5 w-3.5 text-ncit-blue" />
                        {s.mcqCount ?? 0} MCQ ({s.mcqTotalMarks ?? 0} marks)
                      </span>
                    )}
                    {s.examMode !== 'theory' && (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="h-3.5 w-3.5 text-amber-600" />
                        {s.practicalCount ?? 0} Practical (max {s.practicalMaxMarks})
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {s.overrideExamDate || course.examDate || '—'}{' '}
                      {s.overrideStartTime || course.startTime || ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {s.overrideDurationMinutes || course.durationMinutes} min
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/admin/subjects/${s.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-navy px-4 py-2 text-xs font-semibold text-white hover:bg-ncit-navy/90"
                  >
                    {t('questionBank')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {s.canEdit !== false ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {t('edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(s)}
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                        title="Delete subject"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                      Read-Only
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Subject?"
        description={
          <>
            Delete <strong>{pendingDelete?.name}</strong> (<code>{pendingDelete?.code}</code>)? All isolated MCQ &amp; Practical questions and student submissions for this subject will be removed.
          </>
        }
        confirmLabel="Delete Subject"
        tone="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
