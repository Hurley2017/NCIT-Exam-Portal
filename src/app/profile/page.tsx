'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  User as UserIcon,
  KeyRound,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';
import type { SafeUser } from '@/lib/types';
import type { Course } from '@/lib/ems-types';

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const forced = searchParams.get('force') === '1';
  const { notify } = useToast();
  const { t } = useLanguage();

  const [user, setUser] = useState<SafeUser | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/profile');
        if (res.status === 401) {
          window.location.replace('/');
          return;
        }
        const data = await res.json();
        setUser(data.user);
        setCourses(data.enrolledCourses || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone(false);

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setDone(true);
      setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      notify('Password updated successfully!', 'success');

      if (forced && user) {
        router.push(
          user.role === 'teacher' || user.role === 'admin' ? '/admin' : '/student'
        );
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading profile...
      </div>
    );
  }

  if (!user) return null;
  const mustChange = user.role !== 'student' && Boolean(user.mustChangePassword || forced);
  const isStudent = user.role === 'student';

  return (
    <div className="mx-auto max-w-4xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex items-center gap-3">
        {!mustChange && (
          <Link
            href={
              user.role === 'teacher' || user.role === 'admin'
                ? '/admin'
                : '/student'
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        )}
        <div>
          <h1 className="text-2xl font-bold text-ncit-navy">
            {isStudent ? 'Student Profile' : t('profileTitle')}
          </h1>
          <p className="text-xs text-slate-500">
            {isStudent
              ? 'Your Registration Number, Full Name, and enrolled courses.'
              : t('profileSub')}
          </p>
        </div>
      </div>

      {mustChange && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-bold">{t('passwordChangeRequired')}</p>
            <p className="text-xs mt-0.5">
              {t('passwordChangeRequiredDesc')}
            </p>
          </div>
        </div>
      )}

      <div className={`grid gap-6 ${isStudent ? 'max-w-xl' : 'md:grid-cols-12'}`}>
        {/* Profile Card */}
        <div className={`${isStudent ? '' : 'md:col-span-6'} rounded-2xl border border-slate-200 bg-white p-6 space-y-4`}>
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-ncit-blue/10 text-ncit-blue">
              <UserIcon className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ncit-navy">{user.name}</h2>
              <p className="font-mono text-xs font-semibold text-ncit-blue">
                {user.studentId || user.loginId}
              </p>
            </div>
          </div>

          <dl className="space-y-2.5 text-sm">
            {isStudent ? (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Registration Number</dt>
                  <dd className="font-mono font-bold text-ncit-navy">
                    {user.studentId || user.loginId}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="font-semibold text-slate-900">{user.name}</dd>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">{t('roleLabel')}</dt>
                  <dd className="font-semibold capitalize text-slate-900">
                    {user.role === 'admin' ? 'Admin (Owner)' : 'Teacher / Faculty'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Login ID</dt>
                  <dd className="font-mono font-bold text-ncit-navy">
                    {user.loginId}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Mobile Number</dt>
                  <dd className="font-medium text-slate-900">{user.mobile || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900">{user.department || '—'}</dd>
                </div>
                {user.franchiseName && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Center / Franchise</dt>
                    <dd className="font-medium text-slate-900">{user.franchiseName}</dd>
                  </div>
                )}
              </>
            )}
          </dl>

          {isStudent && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-ncit-blue" /> {t('enrolledCourses')}
              </p>
              {courses.length === 0 ? (
                <p className="text-xs text-slate-500">No courses enrolled yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {courses.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                    >
                      <span className="font-mono font-bold text-ncit-navy">{c.code}</span> — {c.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Password Update Card (Teachers & Admin only) */}
        {!isStudent && (
        <form
          onSubmit={handlePasswordChange}
          className="md:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
            <KeyRound className="h-5 w-5 text-ncit-blue" />
            <h2 className="text-lg font-bold text-ncit-navy">{t('changePasswordTitle')}</h2>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {done && (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Password updated successfully.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Current Password{' '}
              {mustChange
                ? user.role === 'teacher'
                  ? '(your temporary password)'
                  : '(your mobile number or temporary password)'
                : ''}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              New Password (min 6 characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-ncit-blue py-2.5 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('updatePasswordBtn')}
          </button>
        </form>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading...</div>}>
      <ProfileContent />
    </Suspense>
  );
}
