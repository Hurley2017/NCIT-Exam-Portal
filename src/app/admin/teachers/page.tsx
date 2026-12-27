'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  UserPlus,
  Search,
  Loader2,
  X,
  Edit3,
  Trash2,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';

interface TeacherRow {
  id: string;
  loginId: string;
  email?: string;
  name: string;
  department?: string;
  mobile?: string;
  franchiseName?: string;
  mustChangePassword?: boolean;
  createdAt?: string;
}

export default function AdminTeachersPage() {
  const { notify } = useToast();
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState('');

  // Add teacher modal
  const [showAdd, setShowAdd] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [department, setDepartment] = useState('Computer Applications');
  const [franchiseName, setFranchiseName] = useState('NCIT Main Center');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit teacher modal
  const [editing, setEditing] = useState<TeacherRow | null>(null);
  const [editLoginId, setEditLoginId] = useState('');
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editFranchise, setEditFranchise] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [deleting, setDeleting] = useState<TeacherRow | null>(null);

  async function loadTeachers() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/teachers');
      if (res.status === 401) {
        window.location.href = '/login?role=admin';
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      setTeachers(data.teachers || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTeachers();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.loginId.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        (item.mobile || '').includes(q)
    );
  }, [teachers, search]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loginId: loginId.trim(),
          name: name.trim(),
          email: email.trim() || undefined,
          mobile: mobile.trim() || undefined,
          department: department.trim() || undefined,
          franchiseName: franchiseName.trim() || undefined,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to create teacher.', 'error');
        return;
      }
      notify(
        'Teacher account created. They must change their password on first login.',
        'success'
      );
      setShowAdd(false);
      setLoginId('');
      setName('');
      setEmail('');
      setMobile('');
      setPassword('');
      loadTeachers();
    } finally {
      setSaving(false);
    }
  }

  function openEdit(item: TeacherRow) {
    setEditing(item);
    setEditLoginId(item.loginId);
    setEditName(item.name);
    setEditEmail(item.email || '');
    setEditMobile(item.mobile || '');
    setEditDept(item.department || '');
    setEditFranchise(item.franchiseName || '');
    setEditNewPassword('');
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    try {
      const payload: Record<string, string> = {
        loginId: editLoginId.trim(),
        name: editName.trim(),
        email: editEmail.trim(),
        mobile: editMobile.trim(),
        department: editDept.trim(),
        franchiseName: editFranchise.trim(),
      };
      if (editNewPassword.trim()) {
        payload.newPassword = editNewPassword;
      }
      const res = await fetch(`/api/admin/teachers/${editing.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to update teacher.', 'error');
        return;
      }
      notify(
        editNewPassword.trim()
          ? 'Teacher updated & password reset. Password change required on next login.'
          : 'Teacher record updated.',
        'success'
      );
      setEditing(null);
      loadTeachers();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    const res = await fetch(`/api/admin/teachers/${deleting.id}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.error || 'Failed to delete teacher.', 'error');
      return;
    }
    notify('Teacher record deleted.', 'success');
    setDeleting(null);
    loadTeachers();
  }

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <AdminNav />

      {forbidden ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-amber-600" />
          <h1 className="mt-3 text-xl font-bold text-amber-900">
            Admin (Owner) Access Only
          </h1>
          <p className="mt-1 text-sm text-amber-800">
            Only the institute owner can create, update, or remove teacher accounts.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-ncit-navy">
                Teacher Account Management
              </h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Create, update, reset passwords, or delete teacher login records. Newly created or reset teachers must change their password on first login.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              Add Teacher
            </button>
          </div>

          <div className="mb-4 relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ID, name, email, mobile..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
              Loading teachers...
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Login ID</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Email / Mobile</th>
                    <th className="px-4 py-3">Password</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        No teacher accounts found.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-ncit-navy">
                          {item.loginId}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.department || '—'}{' '}
                            {item.franchiseName ? `• ${item.franchiseName}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <div>{item.email || '—'}</div>
                          {item.mobile && (
                            <div className="text-slate-500">{item.mobile}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {item.mustChangePassword ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <KeyRound className="h-3 w-3" /> Change Required
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              Updated
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-ncit-navy hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleting(item)}
                              className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50"
                              title="Delete teacher"
                              aria-label={`Delete ${item.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Add Teacher Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAdd}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-ncit-navy">
                  Add Teacher Account
                </h3>
                <p className="text-xs text-slate-500">
                  The teacher must change the temporary password on their first login.
                </p>
              </div>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Teacher Login ID *
                </label>
                <input
                  type="text"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="e.g. NCIT-T002"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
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
                  placeholder="e.g. Prof. Amit Sen"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@ncit.edu.np"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Mobile (optional)
                </label>
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Franchise / Center
                </label>
                <input
                  type="text"
                  value={franchiseName}
                  onChange={(e) => setFranchiseName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Temporary Password * (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Teacher
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Teacher Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleUpdate}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-ncit-navy">
                  Edit Teacher Record
                </h3>
                <p className="text-xs text-slate-500">
                  Updated Login ID or password works immediately for signing in.
                </p>
              </div>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Teacher Login ID *
                </label>
                <input
                  type="text"
                  required
                  value={editLoginId}
                  onChange={(e) => setEditLoginId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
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
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Mobile (optional)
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
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Franchise / Center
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
                  If set, the teacher must change it on their next login.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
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
        open={Boolean(deleting)}
        title="Delete Teacher Account?"
        description={
          deleting
            ? `Are you sure you want to delete ${deleting.name} (${deleting.loginId})? They will immediately lose access to the portal.`
            : ''
        }
        confirmLabel="Delete Teacher"
        tone="danger"
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
