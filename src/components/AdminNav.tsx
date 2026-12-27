'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Users, ClipboardCheck, Zap } from 'lucide-react';

const TABS = [
  { href: '/admin', label: 'Courses & Banks', icon: BookOpen, match: (p: string) => p === '/admin' || p.startsWith('/admin/courses') || p.startsWith('/admin/subjects') },
  { href: '/admin/students', label: 'Students & Import', icon: Users, match: (p: string) => p.startsWith('/admin/students') },
  { href: '/admin/approvals', label: 'Approvals & Marks', icon: ClipboardCheck, match: (p: string) => p.startsWith('/admin/approvals') },
  { href: '/teacher/legacy', label: 'Quick Exams', icon: Zap, match: (p: string) => p.startsWith('/teacher') },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
      {TABS.map(({ href, label, icon: Icon, match }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              active
                ? 'bg-ncit-navy text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </Link>
        );
      })}
    </div>
  );
}
