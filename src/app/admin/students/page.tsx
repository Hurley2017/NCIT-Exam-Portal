'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  UserPlus,
  Upload,
  Search,
  Loader2,
  Check,
  X,
  FileSpreadsheet,
  Edit3,
  Trash2,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';

interface StudentRow {
  id: string;
  loginId: string;
  studentId?: string;
  registrationNumber?: string;
  name: string;
  courseIds: string[];
}

interface CourseOpt {
  id: string;
  code: string;
  name: string;
}

export default function AdminStudentsPage() {
  const { notify } = useToast();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [viewerRole, setViewerRole] = useState<'admin' | 'teacher' | ''>('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const isAdmin = viewerRole === 'admin';

  // Add student form (concise: Registration Number, Full Name, Course(s))
  const [showAdd, setShowAdd] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [name, setName] = useState('');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Excel/CSV import (supports multiple rows per student AND comma-separated courses)
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    created: number;
    updated: number;
    enrollmentsAdded: number;
    rowsProcessed: number;
    unknownCourses: string[];
    unmatchedByStudent?: Array<{ registrationNumber: string; course: string }>;
    skipped: Array<{ row: number; registrationNumber: string; reason: string }>;
  } | null>(null);

  // Unified Edit Student Modal (Registration Number, Full Name, Course(s))
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [editRegNo, setEditRegNo] = useState('');
  const [editName, setEditName] = useState('');
  const [editCourseIds, setEditCourseIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [deletingStudent, setDeletingStudent] = useState<StudentRow | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const [meRes, res] = await Promise.all([
        fetch('/api/auth/me', { cache: 'no-store' }),
        fetch('/api/admin/students', { cache: 'no-store' }),
      ]);
      if (res.status === 401 || res.status === 403 || meRes.status === 401) {
        window.location.replace('/login?role=teacher');
        return;
      }
      if (meRes.ok) {
        const meData = await meRes.json();
        setViewerRole(meData?.user?.role === 'admin' ? 'admin' : 'teacher');
      }
      const data = await res.json();
      setStudents(data.students || []);
      setCourses(data.courses || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const courseNameMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c.code])),
    [courses]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => {
      const reg = (s.registrationNumber || s.studentId || s.loginId).toLowerCase();
      const courseLabels = s.courseIds
        .map((cid) => (courseNameMap.get(cid) || '').toLowerCase())
        .join(' ');
      return (
        s.name.toLowerCase().includes(q) ||
        reg.includes(q) ||
        courseLabels.includes(q)
      );
    });
  }, [students, search, courseNameMap]);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationNumber: registrationNumber.trim().toUpperCase(),
          name: name.trim(),
          courseIds: selectedCourses,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not add student.', 'error');
        return;
      }
      notify(`Added student ${data.student.registrationNumber}.`, 'success');
      setRegistrationNumber('');
      setName('');
      setSelectedCourses([]);
      setShowAdd(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importFile) {
      notify('Please choose an Excel (.xlsx/.xls) or CSV file first.', 'error');
      return;
    }
    setImporting(true);
    setImportSummary(null);
    try {
      const form = new FormData();
      form.append('file', importFile);
      const res = await fetch('/api/admin/students/import', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Import failed.', 'error');
        return;
      }
      setImportSummary(data);
      notify(
        `Imported: ${data.created} new, ${data.updated} updated, ${data.enrollmentsAdded} course enrollment(s) added.`,
        'success'
      );
      setImportFile(null);
      await loadData();
    } finally {
      setImporting(false);
    }
  }

  function openEditStudent(s: StudentRow) {
    setEditingStudent(s);
    setEditRegNo(s.registrationNumber || s.studentId || s.loginId);
    setEditName(s.name);
    setEditCourseIds(s.courseIds || []);
  }

  async function handleUpdateStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/students/${editingStudent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrationNumber: editRegNo.trim().toUpperCase(),
          name: editName.trim(),
          courseIds: editCourseIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to update student.', 'error');
        return;
      }
      notify('Student record updated.', 'success');
      setEditingStudent(null);
      await loadData();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteStudent() {
    if (!deletingStudent) return;
    const res = await fetch(`/api/admin/students/${deletingStudent.id}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.error || 'Failed to delete student.', 'error');
      return;
    }
    notify('Student deleted.', 'success');
    setDeletingStudent(null);
    await loadData();
  }

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy">
            Student Records
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage students with Registration Number, Full Name, and enrolled Course(s). Students enter exams directly using their Registration Number (no password needed).
          </p>
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowImport((v) => !v);
                setShowAdd(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ncit-blue/30 bg-white px-4 py-2 text-sm font-semibold text-ncit-blue hover:bg-ncit-blue/5"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Import Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAdd((v) => !v);
                setShowImport(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
            >
              <UserPlus className="h-4 w-4" />
              Add Student
            </button>
          </div>
        ) : viewerRole === 'teacher' ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 shrink-0">
            View-Only Access — Only Admin can modify student records
          </span>
        ) : null}
      </div>

      <AdminNav />

      {/* Bulk Excel / CSV Import Card */}
      {isAdmin && showImport && (
        <form
          onSubmit={handleImport}
          className="mb-6 rounded-2xl border border-ncit-blue/30 bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ncit-navy">
              Bulk Upload Students (Excel / CSV)
            </h2>
            <button type="button" onClick={() => setShowImport(false)}>
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>
          <div className="space-y-1 text-xs text-slate-600">
            <p>
              Columns:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold">Registration Number</code>,{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold">Full Name</code>,{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold">Course(s)</code>{' '}
              (no password column needed).
            </p>
            <p>
              <strong>Multiple courses supported both ways:</strong> either put multiple rows with the same Registration Number (one course per row) <em>or</em> list comma-separated course codes/names in one cell (e.g. <code>DCA-2026, COC</code>).
            </p>
          </div>
          <div>
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-700 cursor-pointer hover:bg-slate-100">
              <Upload className="h-4 w-4 text-ncit-blue shrink-0" />
              <span className="truncate">
                {importFile ? importFile.name : 'Choose .xlsx, .xls, or .csv file'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
            >
              {importing && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload &amp; Register Students
            </button>
          </div>

          {importSummary && (
            <div className="space-y-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 space-y-1.5">
                <p className="font-bold">
                  Processed {importSummary.rowsProcessed} row(s): {importSummary.created} new student(s) •{' '}
                  {importSummary.updated} updated • {importSummary.enrollmentsAdded} course enrollment(s) added •{' '}
                  {importSummary.skipped.length} skipped
                </p>
                {importSummary.skipped.length > 0 && (
                  <ul className="list-disc pl-5 text-red-700">
                    {importSummary.skipped.slice(0, 10).map((sk) => (
                      <li key={`${sk.row}-${sk.registrationNumber}`}>
                        Row {sk.row} ({sk.registrationNumber || 'empty'}): {sk.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {importSummary.unknownCourses?.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
                  <p className="font-semibold">
                    Course not added — student(s) were still added.
                  </p>
                  {importSummary.unmatchedByStudent && importSummary.unmatchedByStudent.length > 0 ? (
                    <ul className="list-disc pl-5 text-amber-800">
                      {importSummary.unmatchedByStudent.slice(0, 15).map((u, idx) => (
                        <li key={`${u.registrationNumber}-${u.course}-${idx}`}>
                          <span className="font-mono font-semibold">{u.registrationNumber}</span>:{' '}
                          <span className="font-mono">&ldquo;{u.course}&rdquo;</span> not found (course not added)
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-amber-800">
                      Not found: <span className="font-mono font-semibold">{importSummary.unknownCourses.join(', ')}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {/* Add Student Form (Concise) */}
      {isAdmin && showAdd && (
        <form
          onSubmit={handleAddStudent}
          className="mb-6 rounded-2xl border border-ncit-blue/30 bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ncit-navy">Add New Student</h2>
            <button type="button" onClick={() => setShowAdd(false)}>
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Registration Number *
              </label>
              <input
                type="text"
                required
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                placeholder="e.g. NCIT100003"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya Roy"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Course(s)</p>
            {courses.length === 0 ? (
              <p className="text-xs text-slate-400">No courses created yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {courses.map((c) => {
                  const checked = selectedCourses.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSelectedCourses((prev) =>
                          checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        checked
                          ? 'border-ncit-blue bg-ncit-blue/10 text-ncit-blue'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                      <span className="font-mono">{c.code}</span>
                      <span className="font-normal text-slate-600 hidden sm:inline">
                        — {c.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-5 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Student
            </button>
          </div>
        </form>
      )}

      {/* Search Bar */}
      <div className="mb-4 relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Registration #, name, or course..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
        />
      </div>

      {/* Concise Students Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading students...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Registration Number</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Course(s)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">
                    No student records found.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-ncit-navy">
                      {s.registrationNumber || s.studentId || s.loginId}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {s.name}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {s.courseIds.length === 0 ? (
                          <span className="text-xs text-slate-400">None</span>
                        ) : (
                          s.courseIds.map((cid) => (
                            <span
                              key={cid}
                              className="rounded bg-ncit-blue/10 px-2 py-0.5 font-mono text-[10px] font-bold text-ncit-blue"
                            >
                              {courseNameMap.get(cid) || 'Course'}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isAdmin ? (
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => openEditStudent(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-ncit-navy hover:bg-slate-100"
                            title="Edit student information"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingStudent(s)}
                            className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50"
                            title="Delete student"
                            aria-label={`Delete ${s.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400">
                          View only
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Unified Edit Student Modal (Registration Number, Full Name, Course(s)) */}
      {editingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleUpdateStudent}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-ncit-navy">
                  Edit Student Information
                </h3>
                <p className="text-xs text-slate-500">
                  Update Registration Number, Full Name, or enrolled Course(s).
                </p>
              </div>
              <button type="button" onClick={() => setEditingStudent(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Registration Number *
                </label>
                <input
                  type="text"
                  required
                  value={editRegNo}
                  onChange={(e) => setEditRegNo(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Course(s)</p>
                {courses.length === 0 ? (
                  <p className="text-xs text-slate-400">No courses available.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {courses.map((c) => {
                      const checked = editCourseIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm cursor-pointer ${
                            checked
                              ? 'border-ncit-blue bg-ncit-blue/5'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditCourseIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== c.id)
                                  : [...prev, c.id]
                              )
                            }
                            className="h-4 w-4 rounded text-ncit-blue"
                          />
                          <span className="font-mono text-xs font-bold text-ncit-navy">
                            {c.code}
                          </span>
                          <span className="text-slate-700 truncate text-xs">
                            {c.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
              >
                {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingStudent)}
        title="Delete Student Record?"
        description={
          deletingStudent
            ? `Are you sure you want to delete ${deletingStudent.name} (${deletingStudent.registrationNumber || deletingStudent.loginId})? All enrollments, attempts, and submissions for this student will be removed.`
            : ''
        }
        confirmLabel="Delete Student"
        tone="danger"
        onCancel={() => setDeletingStudent(null)}
        onConfirm={handleDeleteStudent}
      />
    </div>
  );
}
