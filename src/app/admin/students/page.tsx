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
  KeyRound,
  Edit3,
  Trash2,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';

interface StudentRow {
  id: string;
  loginId: string;
  studentId?: string;
  name: string;
  mobile?: string;
  department?: string;
  franchiseName?: string;
  mustChangePassword?: boolean;
  courseIds: string[];
}

interface CourseOpt {
  id: string;
  code: string;
  name: string;
}

export default function AdminStudentsPage() {
  const { notify } = useToast();
  const { t } = useLanguage();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [viewerRole, setViewerRole] = useState<'admin' | 'teacher' | ''>('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const isAdmin = viewerRole === 'admin';

  // Add student modal/drawer
  const [showAdd, setShowAdd] = useState(false);
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [department, setDepartment] = useState('Computer Applications');
  const [franchiseName, setFranchiseName] = useState('NCIT Main Center');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Excel/CSV import
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [defaultCourseId, setDefaultCourseId] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    created: number;
    updated: number;
    skipped: Array<{ row: number; enrollmentNumber: string; reason: string }>;
  } | null>(null);

  // Edit enrollment modal
  const [editingEnroll, setEditingEnroll] = useState<StudentRow | null>(null);
  const [enrollDraft, setEnrollDraft] = useState<string[]>([]);

  // Edit student record modal
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [editEnrollment, setEditEnrollment] = useState('');
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editFranchise, setEditFranchise] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete student confirmation
  const [deletingStudent, setDeletingStudent] = useState<StudentRow | null>(null);

  function openEditStudent(s: StudentRow) {
    setEditingStudent(s);
    setEditEnrollment(s.studentId || s.loginId);
    setEditName(s.name);
    setEditMobile(s.mobile || '');
    setEditDept(s.department || '');
    setEditFranchise(s.franchiseName || '');
    setEditNewPassword('');
  }

  async function handleUpdateStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    try {
      const payload: Record<string, string> = {
        enrollmentNumber: editEnrollment.trim().toUpperCase(),
        name: editName.trim(),
        mobile: editMobile.trim(),
        department: editDept.trim(),
        franchiseName: editFranchise.trim(),
      };
      if (editNewPassword.trim()) {
        payload.newPassword = editNewPassword;
      }
      const res = await fetch(`/api/admin/students/${editingStudent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to update student.', 'error');
        return;
      }
      notify(
        editNewPassword.trim()
          ? 'Student updated & password reset. Student must change password on next login.'
          : 'Student record updated.',
        'success'
      );
      setEditingStudent(null);
      loadData();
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
    loadData();
  }

  async function loadData() {
    setLoading(true);
    try {
      const [meRes, res] = await Promise.all([
        fetch('/api/auth/me'),
        fetch('/api/admin/students'),
      ]);
      if (res.status === 401 || res.status === 403 || meRes.status === 401) {
        window.location.href = '/login?role=teacher';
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.studentId || s.loginId).toLowerCase().includes(q) ||
        (s.mobile || '').includes(q)
    );
  }, [students, search]);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enrollmentNumber,
          name,
          mobile,
          department,
          franchiseName,
          courseIds: selectedCourses,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not add student.', 'error');
        return;
      }
      notify(
        `Created ${data.student.loginId} (default password = mobile number).`,
        'success'
      );
      setShowAdd(false);
      setEnrollmentNumber('');
      setName('');
      setMobile('');
      setSelectedCourses([]);
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importFile) {
      notify('Select an Excel (.xlsx/.xls) or CSV file first.', 'error');
      return;
    }
    setImporting(true);
    setImportSummary(null);
    try {
      const form = new FormData();
      form.append('file', importFile);
      if (defaultCourseId) form.append('defaultCourseId', defaultCourseId);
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
      notify(`Imported: ${data.created} created, ${data.updated} updated.`, 'success');
      await loadData();
    } finally {
      setImporting(false);
    }
  }

  async function saveEnrollments() {
    if (!editingEnroll) return;
    const res = await fetch(`/api/admin/students/${editingEnroll.id}/enrollments`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseIds: enrollDraft }),
    });
    if (res.ok) {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === editingEnroll.id ? { ...s, courseIds: enrollDraft } : s
        )
      );
      notify(`Updated courses for ${editingEnroll.loginId}.`, 'success');
      setEditingEnroll(null);
    } else {
      notify('Failed to update enrollments.', 'error');
    }
  }

  const courseNameMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c.code])),
    [courses]
  );

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy">
            {t('studentsTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('studentsSub')}
          </p>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowImport((v) => !v);
                setShowAdd(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ncit-blue/30 bg-white px-4 py-2 text-sm font-semibold text-ncit-blue hover:bg-ncit-blue/5"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {t('importExcelCsv')}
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
              {t('addStudent')}
            </button>
          </div>
        ) : viewerRole === 'teacher' ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
            View-Only Access — Only Admin can modify student records
          </span>
        ) : null}
      </div>

      <AdminNav />

      {/* Bulk Excel Import Card */}
      {showImport && (
        <form
          onSubmit={handleImport}
          className="mb-6 rounded-2xl border border-ncit-blue/30 bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ncit-navy">
              {t('bulkImportTitle')}
            </h2>
            <button type="button" onClick={() => setShowImport(false)}>
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Supported column headers:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">Enrollment Number</code>,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">Mobile Number</code>,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">Full Name</code>,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">Department</code>,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">Course Codes</code>{' '}
            (comma-separated, e.g. <code>DCA-2026</code>).
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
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
            <select
              value={defaultCourseId}
              onChange={(e) => setDefaultCourseId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Default course to enroll (optional)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
            >
              {importing && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('uploadRegisterStudents')}
            </button>
          </div>

          {importSummary && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 space-y-1">
              <p className="font-bold">
                Import complete: {importSummary.created} created • {importSummary.updated} updated •{' '}
                {importSummary.skipped.length} skipped
              </p>
              {importSummary.skipped.length > 0 && (
                <ul className="list-disc pl-5 text-red-700">
                  {importSummary.skipped.slice(0, 10).map((sk) => (
                    <li key={`${sk.row}-${sk.enrollmentNumber}`}>
                      Row {sk.row} ({sk.enrollmentNumber || 'empty'}): {sk.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </form>
      )}

      {/* Add Student Form */}
      {showAdd && (
        <form
          onSubmit={handleAddStudent}
          className="mb-6 rounded-2xl border border-ncit-blue/30 bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ncit-navy">
              Register New Student (Auto Credentials)
            </h2>
            <button type="button" onClick={() => setShowAdd(false)}>
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Enrollment Number (Login ID) *
              </label>
              <input
                type="text"
                required
                value={enrollmentNumber}
                onChange={(e) => setEnrollmentNumber(e.target.value.toUpperCase())}
                placeholder="e.g. NCIT100003"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Mobile Number (Default Password) *
              </label>
              <input
                type="text"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="e.g. 9876543210"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Franchise / Center</label>
              <input
                type="text"
                value={franchiseName}
                onChange={(e) => setFranchiseName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">
              Enroll in Courses (select one or more):
            </p>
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
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      checked
                        ? 'border-ncit-blue bg-ncit-blue/10 text-ncit-blue'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                    {c.code} — {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Student &amp; Generate Login
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <div className="mb-4 relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by Enrollment #, name, or mobile..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading students...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Enrollment #</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3">Enrolled Courses</th>
                <th className="px-4 py-3">Password</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-ncit-navy">
                    {s.studentId || s.loginId}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{s.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {s.department || '—'} {s.franchiseName ? `• ${s.franchiseName}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{s.mobile || '—'}</td>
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
                  <td className="px-4 py-3">
                    {s.mustChangePassword ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <KeyRound className="h-3 w-3" /> Default
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        Updated
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isAdmin ? (
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => openEditStudent(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-ncit-navy hover:bg-slate-100"
                          title="Edit student record or reset password"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEnroll(s);
                            setEnrollDraft(s.courseIds);
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-ncit-navy hover:bg-slate-100"
                        >
                          {t('manageCourses')}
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Multi-course Enrollment Modal */}
      {editingEnroll && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-ncit-navy">
                  Enrolled Courses
                </h3>
                <p className="text-xs text-slate-500">
                  {editingEnroll.name} ({editingEnroll.studentId || editingEnroll.loginId})
                </p>
              </div>
              <button type="button" onClick={() => setEditingEnroll(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {courses.map((c) => {
                const checked = enrollDraft.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-sm cursor-pointer ${
                      checked
                        ? 'border-ncit-blue bg-ncit-blue/5'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setEnrollDraft((prev) =>
                          checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className="h-4 w-4 rounded text-ncit-blue"
                    />
                    <span className="font-mono text-xs font-bold text-ncit-navy">
                      {c.code}
                    </span>
                    <span className="text-slate-700 truncate">{c.name}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEnroll(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEnrollments}
                className="rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
              >
                Save Enrollments
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Record / Reset Password Modal */}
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
                  Edit Student Record
                </h3>
                <p className="text-xs text-slate-500">
                  Changes take effect immediately for student login.
                </p>
              </div>
              <button type="button" onClick={() => setEditingStudent(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Enrollment Number (Login ID) *
                </label>
                <input
                  type="text"
                  required
                  value={editEnrollment}
                  onChange={(e) => setEditEnrollment(e.target.value.toUpperCase())}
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
                <label className="block text-xs font-semibold text-slate-700">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={editMobile}
                  onChange={(e) => setEditMobile(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Department
                </label>
                <input
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Franchise / Center Name
                </label>
                <input
                  type="text"
                  value={editFranchise}
                  onChange={(e) => setEditFranchise(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <label className="block text-xs font-semibold text-amber-900">
                  Reset Temporary Password (optional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-amber-800">
                  If set, the student will be required to change it on their next login.
                </p>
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
            ? `Are you sure you want to delete ${deletingStudent.name} (${deletingStudent.studentId || deletingStudent.loginId})? All enrollments, attempts, and submissions for this student will be removed.`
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
