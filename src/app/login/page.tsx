'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, ShieldCheck, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

type StaffRole = 'teacher' | 'admin';

function LoginForm() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const roleParam = searchParams.get('role');
  const initialRole: StaffRole = roleParam === 'admin' ? 'admin' : 'teacher';
  const nextUrl = searchParams.get('next');

  const [role, setRole] = useState<StaffRole>(initialRole);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ identifier: identifier.trim(), password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed.');
        return;
      }

      const mustChange =
        data.user.role === 'teacher' && Boolean(data.user.mustChangePassword);

      const destination = mustChange
        ? '/profile?force=1'
        : nextUrl && nextUrl.startsWith('/')
        ? nextUrl
        : '/admin';
      window.location.replace(destination);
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
            Staff Sign In
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Sign in as Teacher or Admin (Owner)
          </p>
        </div>

        {/* Staff Role Tabs (Teacher & Admin only — students use Registration Number on /) */}
        <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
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
              {role === 'admin' ? t('adminIdLabel') : t('teacherIdLabel')}
            </label>
            <input
              id="identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={
                role === 'admin' ? t('adminIdPlaceholder') : t('teacherIdPlaceholder')
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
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
                : 'bg-ncit-navy hover:bg-slate-800'
            }`}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {role === 'admin' ? t('signInAsAdmin') : t('signInAsTeacher')}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ncit-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Student? Enter with your Registration Number
          </Link>
          <p className="text-[11px] text-slate-500">
            {t('accountsManagedByAdmin')}
          </p>
        </div>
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
