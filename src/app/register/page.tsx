'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { GraduationCap, BookOpen, AlertCircle, Loader2 } from 'lucide-react';
import type { Role } from '@/lib/types';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

function RegisterForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const initialRole: Role =
    searchParams.get('role') === 'teacher' ? 'teacher' : 'student';

  const [role, setRole] = useState<Role>(initialRole);
  const [name, setName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Computer Engineering');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          loginId: loginId.trim().toUpperCase(),
          studentId: role === 'student' ? loginId.trim().toUpperCase() : undefined,
          email: email.trim() || undefined,
          password,
          role,
          department,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }

      router.push(data.user.role === 'teacher' ? '/teacher' : '/student');
      router.refresh();
    } catch {
      setError(t('networkError'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <BrandLogo
            variant="full"
            className="h-24 sm:h-28 w-auto"
            alt="NCIT Official Logo"
          />
          <h1 className="mt-3 text-xl sm:text-2xl font-bold text-ncit-navy">
            {t('createAccountTitle')}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            {t('createAccountSubtitle')}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setRole('student');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-all ${
              role === 'student'
                ? 'bg-white text-ncit-blue shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            {t('student')}
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('teacher');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-all ${
              role === 'teacher'
                ? 'bg-white text-ncit-navy shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            {t('teacher')}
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
            <label className="block text-sm font-medium text-slate-700">
              {t('fullNameLabel')}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={role === 'teacher' ? 'Prof. Jane Doe' : 'Ananya Das'}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              {role === 'student' ? t('studentIdLabel') : 'Teacher ID'} *
            </label>
            <input
              type="text"
              required
              value={loginId}
              onChange={(e) => setLoginId(e.target.value.toUpperCase())}
              placeholder={role === 'student' ? t('studentIdPlaceholder') : 'e.g. NCIT-T002'}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
            {role === 'student' && (
              <p className="mt-1 text-[11px] text-slate-500">
                {t('studentIdFormatHint')}
              </p>
            )}
          </div>

          {role === 'teacher' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                {t('emailOptionalLabel')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@ncit.edu.np"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              {t('departmentLabel')}
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Computer Engineering"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              {t('passwordLabel')}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('passwordPlaceholder')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-ncit-blue py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {role === 'teacher' ? t('createTeacherBtn') : t('createStudentBtn')}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          {t('haveAccount')}{' '}
          <Link
            href={`/login?role=${role}`}
            className="font-semibold text-ncit-blue hover:underline"
          >
            {t('signIn')}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
