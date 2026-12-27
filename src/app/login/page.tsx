'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { GraduationCap, BookOpen, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import type { Role } from '@/lib/types';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

function LoginForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const roleParam = searchParams.get('role');
  const initialRole: Role =
    roleParam === 'admin' ? 'admin' : roleParam === 'teacher' ? 'teacher' : 'student';
  const nextUrl = searchParams.get('next');

  const [role, setRole] = useState<Role>(initialRole);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cleanedId =
        role === 'student' ? identifier.trim().toUpperCase() : identifier.trim();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanedId, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed.');
        return;
      }

      const mustChange =
        (data.user.role === 'student' || data.user.role === 'teacher') &&
        Boolean(data.user.mustChangePassword);

      const destination = mustChange
        ? '/profile?force=1'
        : nextUrl && nextUrl.startsWith('/')
        ? nextUrl
        : data.user.role === 'admin' || data.user.role === 'teacher'
        ? '/admin'
        : '/student';
      router.push(destination);
      router.refresh();
    } catch {
      setError(t('networkError'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <BrandLogo
            variant="full"
            className="h-24 sm:h-28 w-auto"
            alt="NCIT Official Logo"
          />
          <h1 className="mt-3 text-xl sm:text-2xl font-bold text-ncit-navy">
            {t('signInTitle')}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            {t('signInSubtitle')}
          </p>
        </div>

        {/* Role Tabs */}
        <div className="mt-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setRole('student');
              setIdentifier('');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all ${
              role === 'student'
                ? 'bg-white text-ncit-blue shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="h-4 w-4 shrink-0" />
            <span>{t('student')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('teacher');
              setIdentifier('');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all ${
              role === 'teacher'
                ? 'bg-white text-ncit-navy shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>{t('teacher')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('admin');
              setIdentifier('');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all ${
              role === 'admin'
                ? 'bg-white text-amber-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{t('admin')}</span>
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="identifier"
              className="block text-sm font-medium text-slate-700"
            >
              {role === 'student'
                ? t('studentIdLabel')
                : role === 'admin'
                ? t('adminIdLabel')
                : t('teacherIdLabel')}
            </label>
            <input
              id="identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) =>
                setIdentifier(
                  role === 'student'
                    ? e.target.value.toUpperCase()
                    : e.target.value
                )
              }
              placeholder={
                role === 'student'
                  ? t('studentIdPlaceholder')
                  : role === 'admin'
                  ? t('adminIdPlaceholder')
                  : t('teacherIdPlaceholder')
              }
              className={`mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20 ${
                role === 'student' ? 'font-mono uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal' : ''
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700"
            >
              {t('passwordLabel')}
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('passwordPlaceholder')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 ${
              role === 'admin'
                ? 'bg-amber-600 hover:bg-amber-700'
                : role === 'teacher'
                ? 'bg-ncit-navy hover:bg-slate-800'
                : 'bg-ncit-blue hover:bg-ncit-blue-dark'
            }`}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {role === 'admin'
              ? t('signInAsAdmin')
              : role === 'teacher'
              ? t('signInAsTeacher')
              : t('signInAsStudent')}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          {t('accountsManagedByAdmin')}
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
