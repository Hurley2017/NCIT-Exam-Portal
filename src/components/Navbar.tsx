'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, GraduationCap, BookOpen, LayoutDashboard, ShieldCheck, Loader2 } from 'lucide-react';
import type { SafeUser } from '@/lib/types';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useLanguage } from '@/components/LanguageProvider';

interface NavbarProps {
  user: SafeUser | null;
}

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [loggingOut, setLoggingOut] = useState(false);

  // Hide global navbar inside live exam route to keep the screen distraction-free
  if (pathname.startsWith('/exam/')) {
    return null;
  }

  const isStaff = user ? user.role === 'teacher' || user.role === 'admin' : false;
  const homeHref = user ? (isStaff ? '/admin' : '/student') : '/';

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Proceed with hard navigation even if the network request timed out
    }
    // Full page replace clears all Next.js router/client caches immediately
    window.location.replace(isStaff ? '/login' : '/');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <Link
          href={homeHref}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 group"
          aria-label="NCIT Exam Portal Home"
        >
          <BrandLogo
            variant="horizontal"
            emblemClassName="h-8 w-8 sm:h-10 sm:w-10"
            wordmarkClassName="h-3.5 sm:h-[18px] w-auto"
          />
          <span className="hidden md:inline-block border-l border-slate-200 pl-2.5 leading-tight">
            <span className="block text-sm font-bold tracking-tight text-ncit-navy group-hover:text-ncit-blue transition-colors whitespace-nowrap">
              {t('examPortal')}
            </span>
            <span className="block text-[10px] font-medium text-slate-500 whitespace-nowrap">
              {t('onlineAssessment')}
            </span>
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageSwitcher />

          {user ? (
            <>
              <Link
                href={isStaff ? '/admin' : '/student'}
                className="hidden lg:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                <LayoutDashboard className="h-4 w-4 text-ncit-blue" />
                {t('dashboard')}
              </Link>

              <Link
                href="/profile"
                className="hidden xs:flex sm:flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 sm:px-2.5 py-1 hover:border-ncit-blue/40 transition-colors"
                title="View profile & change password"
              >
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                ) : user.role === 'teacher' ? (
                  <BookOpen className="h-3.5 w-3.5 text-ncit-navy shrink-0" />
                ) : (
                  <GraduationCap className="h-3.5 w-3.5 text-ncit-blue shrink-0" />
                )}
                <span className="hidden sm:inline text-xs font-semibold text-slate-800 max-w-[110px] truncate">
                  {user.role === 'student' ? user.studentId || user.loginId : user.name}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${
                    user.role === 'admin'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-ncit-blue/10 text-ncit-blue'
                  }`}
                >
                  {user.role === 'admin'
                    ? t('admin')
                    : user.role === 'teacher'
                    ? t('teacher')
                    : t('student')}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors disabled:opacity-50 whitespace-nowrap"
                title={t('logout')}
                aria-label={t('logout')}
              >
                {loggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                ) : (
                  <LogOut className="h-4 w-4 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {loggingOut ? 'Logging out...' : t('logout')}
                </span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/"
                className="hidden sm:inline-flex rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Student Portal
              </Link>
              <Link
                href="/login"
                className="rounded-lg bg-ncit-navy px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Staff Sign In
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
