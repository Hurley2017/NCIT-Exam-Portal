'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Calendar,
  Clock,
  BookOpen,
  Users,
  Trash2,
  ArrowRight,
  Loader2,
  X,
  Edit3,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';
import type { Course } from '@/lib/ems-types';

export default function AdminCoursesPage() {
  const { notify } = useToast();
  const { t } = useLanguage();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Course | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [examDate, setExamDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [enforceSchedule, setEnforceSchedule] = useState(true);
  const [isActive, setIsActive] = useState(true);

  async function loadCourses() {
    setLoading(true);
    try {
      const [profRes, res] = await Promise.all([
        fetch('/api/profile'),
        fetch('/api/admin/courses'),
      ]);
      if (res.status === 401 || res.status === 403 || profRes.status === 401) {
        window.location.href = '/login?role=teacher';
        return;
      }
      if (profRes.ok) {
        const profData = await profRes.json();
        if (
          (profData.user?.role === 'teacher' || profData.user?.role === 'student') &&
          profData.user?.mustChangePassword
        ) {
          window.location.href = '/profile?force=1';
          return;
        }
      }
      const data = await res.json();
      setCourses(data.courses || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCourses();
  }, []);

  function openCreate() {
    setEditing(null);
    setCode('');
    setName('');
    setDescription('');
    setExamDate(new Date().toISOString().slice(0, 10));
    setStartTime('10:00');
    setDurationMinutes(60);
    setEnforceSchedule(true);
    setIsActive(true);
    setShowForm(true);
  }

  function openEdit(c: Course) {
    setEditing(c);
    setCode(c.code);
    setName(c.name);
    setDescription(c.description || '');
    setExamDate(c.examDate || '');
    setStartTime(c.startTime || '10:00');
    setDurationMinutes(c.durationMinutes || 60);
    setEnforceSchedule(c.enforceSchedule !== false);
    setIsActive(c.isActive);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/admin/courses/${editing.id}`
        : '/api/admin/courses';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          name,
          description,
          examDate: examDate || null,
          startTime: startTime || null,
          durationMinutes: Number(durationMinutes),
          enforceSchedule,
          isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not save course.', 'error');
        return;
      }
      notify(editing ? 'Course updated.' : 'Course created.', 'success');
      setShowForm(false);
      await loadCourses();
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const res = await fetch(`/api/admin/courses/${pendingDelete.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setCourses((prev) => prev.filter((c) => c.id !== pendingDelete.id));
      notify(`Deleted course "${pendingDelete.name}".`, 'info');
      setPendingDelete(null);
    } else {
      const errData = await res.json().catch(() => ({}));
      notify(errData.error || 'Failed to delete course.', 'error');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy">
            {t('adminPanelTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('adminPanelSub')}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-ncit-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark"
        >
          <Plus className="h-4 w-4" />
          {t('addCourse')}
        </button>
      </div>

      <AdminNav />

      {/* Create / Edit Course Drawer Card */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-6 rounded-2xl border border-ncit-blue/30 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-ncit-navy">
              {editing ? `Edit Course (${editing.code})` : 'Create New Course'}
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
                Course Code *
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. DCA-2026"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Course Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Diploma in Computer Applications"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional overview shown to enrolled students..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Default Exam Date
              </label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Start Time (IST)
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Default Duration (minutes)
              </label>
              <input
                type="number"
                min={5}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-5">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforceSchedule}
                  onChange={(e) => setEnforceSchedule(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-ncit-blue"
                />
                {t('enforceScheduleLabel')}
              </label>
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                {t('courseActiveLabel')}
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? t('saveCourse') : t('createNewCourse')}
              </button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading courses...
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-ncit-navy">No courses yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Create your first course to add subjects and build question banks.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {courses.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 hover:border-ncit-blue/40 hover:shadow-sm transition-all"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-ncit-blue/10 px-2 py-0.5 font-mono text-xs font-bold text-ncit-blue">
                    {c.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        c.enforceSchedule !== false
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.enforceSchedule !== false
                        ? t('scheduleStrictBadge')
                        : t('scheduleFlexibleBadge')}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        c.isActive
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {c.isActive ? t('active') : t('inactive')}
                    </span>
                  </div>
                </div>

                <h2 className="text-lg font-bold text-ncit-navy">{c.name}</h2>
                {c.description && (
                  <p className="text-xs text-slate-600 line-clamp-2">{c.description}</p>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" />
                    {c.subjectCount ?? 0} subject(s)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {c.enrollmentCount ?? 0} student(s)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {c.durationMinutes} min
                  </span>
                  {c.examDate && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {c.examDate} {c.startTime || ''}
                    </span>
                  )}
                  {c.createdByName && (
                    <span className="inline-flex items-center gap-1 text-ncit-navy font-medium">
                      Added by: {c.createdByName}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <Link
                  href={`/admin/courses/${c.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-ncit-navy/90"
                >
                  {t('manageSubjects')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {c.canEdit !== false ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {t('edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(c)}
                      className="rounded-lg px-2 py-1.5 text-xs text-red-600 hover:bg-red-50"
                      title="Delete course"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                    Read-Only
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Course?"
        description={
          <>
            Delete <strong>{pendingDelete?.name}</strong> (<code>{pendingDelete?.code}</code>)? All mapped subjects, question bank items, attempts, and uploaded files under this course will also be removed.
          </>
        }
        confirmLabel="Delete Course"
        tone="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
