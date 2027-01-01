'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Activity,
  RefreshCw,
  Search,
  Users,
  Clock,
  CheckCircle2,
  UserCheck,
  Loader2,
  Download,
  ExternalLink,
  BookOpen,
  Zap,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';

interface ActiveStudentRef {
  name: string;
  regNo: string;
  startedAt: string;
}

interface UnifiedExamItem {
  id: string;
  source: 'ems' | 'quick';
  code: string;
  title: string;
  subtitle: string;
  examTypeLabel: string;
  status: 'live' | 'open' | 'upcoming' | 'ended' | 'draft';
  teacherId: string;
  teacherName: string;
  teacherLoginId: string;
  durationMinutes: number;
  scheduleLabel: string;
  questionSummary: string;
  totalMarks: number;
  activeCount: number;
  activeStudents: ActiveStudentRef[];
  completedCount: number;
  pendingReviewCount: number;
  manageHref: string;
  resultsHref: string;
  exportHref?: string;
}

interface SummaryStats {
  totalExams: number;
  activeAttemptsNow: number;
  liveOrOpenCount: number;
  totalCompleted: number;
  totalPendingReview: number;
}

export default function LiveExamsPage() {
  const [exams, setExams] = useState<UnifiedExamItem[]>([]);
  const [summary, setSummary] = useState<SummaryStats>({
    totalExams: 0,
    activeAttemptsNow: 0,
    liveOrOpenCount: 0,
    totalCompleted: 0,
    totalPendingReview: 0,
  });
  const [viewerRole, setViewerRole] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'ems' | 'quick'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'taking' | 'live' | 'upcoming' | 'draft'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadExams = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/admin/exams', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        window.location.replace('/login?role=teacher');
        return;
      }
      const data = await res.json();
      setExams(data.exams || []);
      if (data.summary) setSummary(data.summary);
      setViewerRole(data.viewerRole || '');
      setLastUpdated(new Date().toLocaleTimeString());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadExams(false);
  }, [loadExams]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => loadExams(true), 30000);
    return () => clearInterval(id);
  }, [autoRefresh, loadExams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (statusFilter === 'taking' && item.activeCount === 0) return false;
      if (statusFilter === 'live' && item.status !== 'live' && item.status !== 'open') return false;
      if (statusFilter === 'upcoming' && item.status !== 'upcoming') return false;
      if (statusFilter === 'draft' && item.status !== 'draft' && item.status !== 'ended') return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.teacherName.toLowerCase().includes(q) ||
        item.teacherLoginId.toLowerCase().includes(q)
      );
    });
  }, [exams, search, sourceFilter, statusFilter]);

  const statusBadge = (status: UnifiedExamItem['status']) => {
    switch (status) {
      case 'live':
        return 'bg-emerald-100 text-emerald-700';
      case 'open':
        return 'bg-sky-100 text-sky-800';
      case 'upcoming':
        return 'bg-blue-100 text-ncit-blue';
      case 'ended':
        return 'bg-slate-200 text-slate-600';
      default:
        return 'bg-amber-100 text-amber-800';
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy flex items-center gap-2">
            <Activity className="h-6 w-6 text-emerald-600" />
            Live Exams &amp; Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {viewerRole === 'admin'
              ? 'Full admin view — all ongoing EMS subject exams and Quick Exams across every teacher.'
              : 'Showing your respective EMS subject exams and Quick Exams.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-emerald-600"
            />
            Auto 30s
          </label>
          <button
            type="button"
            onClick={() => loadExams(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-ncit-navy hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <AdminNav />

      {/* Live KPI Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500">Total Exams</p>
          <p className="mt-1 text-2xl font-extrabold text-ncit-navy tabular-nums">
            {summary.totalExams}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-[11px] font-bold uppercase text-emerald-800">Taking Now</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {summary.activeAttemptsNow}
          </p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
          <p className="text-[11px] font-bold uppercase text-sky-800">Live / Open</p>
          <p className="mt-1 text-2xl font-extrabold text-sky-700 tabular-nums">
            {summary.liveOrOpenCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500">Submissions</p>
          <p className="mt-1 text-2xl font-extrabold text-ncit-navy tabular-nums">
            {summary.totalCompleted}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-col sm:flex-row flex-wrap gap-2.5 items-stretch sm:items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              viewerRole === 'admin'
                ? 'Search exam, code, course, or teacher...'
                : 'Search exam, code, or course...'
            }
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | 'ems' | 'quick')}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Types</option>
          <option value="ems">Course / Subject Exams</option>
          <option value="quick">Quick Exams</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'taking' | 'live' | 'upcoming' | 'draft')
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="taking">Students Taking Now</option>
          <option value="live">Live / Open</option>
          <option value="upcoming">Upcoming</option>
          <option value="draft">Draft / Closed</option>
        </select>

        {lastUpdated && (
          <span className="text-[11px] text-slate-400 sm:ml-auto">
            Updated {lastUpdated}
          </span>
        )}
      </div>

      {/* Unified Exam List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading exams...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No exams match the current filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const expanded = expandedId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border bg-white p-5 space-y-3 transition-colors ${
                  item.activeCount > 0 ? 'border-emerald-300 shadow-sm' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          item.source === 'ems'
                            ? 'bg-ncit-navy/10 text-ncit-navy'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {item.source === 'ems' ? (
                          <BookOpen className="h-3 w-3" />
                        ) : (
                          <Zap className="h-3 w-3" />
                        )}
                        {item.source === 'ems' ? 'Course Exam' : 'Quick Exam'}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {item.code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusBadge(item.status)}`}
                      >
                        {item.status}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {item.examTypeLabel}
                      </span>
                      {item.activeCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : item.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                          {item.activeCount} taking now
                          {expanded ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      )}
                      {item.pendingReviewCount > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          {item.pendingReviewCount} pending grading
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-ncit-navy">{item.title}</h2>
                    <p className="text-xs text-slate-500">{item.subtitle}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                      <span className="inline-flex items-center gap-1 font-semibold text-ncit-navy bg-slate-100 rounded-md px-2 py-0.5">
                        <UserCheck className="h-3.5 w-3.5 text-ncit-blue shrink-0" />
                        Added by: {item.teacherName}
                        {item.teacherLoginId ? (
                          <span className="font-mono text-[10px] text-slate-500 ml-0.5">
                            ({item.teacherLoginId})
                          </span>
                        ) : null}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {item.durationMinutes} min • {item.scheduleLabel}
                      </span>
                      <span>
                        {item.questionSummary} • {item.totalMarks} marks
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {item.completedCount} submitted
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Link
                      href={item.resultsHref}
                      className="inline-flex items-center gap-1 rounded-lg bg-ncit-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-ncit-navy/90"
                    >
                      <Users className="h-3.5 w-3.5" /> Results
                    </Link>
                    {item.exportHref && (
                      <a
                        href={item.exportHref}
                        className="inline-flex items-center gap-1 rounded-lg border border-ncit-blue/30 bg-ncit-blue/5 px-3 py-1.5 text-xs font-semibold text-ncit-blue hover:bg-ncit-blue/10"
                      >
                        <Download className="h-3.5 w-3.5" /> Q&amp;A CSV
                      </a>
                    )}
                    <Link
                      href={item.manageHref}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Manage
                    </Link>
                  </div>
                </div>

                {expanded && item.activeStudents.length > 0 && (
                  <div className="border-t border-emerald-100 pt-3">
                    <p className="text-[11px] font-bold uppercase text-emerald-800 mb-2">
                      Students currently taking this exam:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {item.activeStudents.map((st, idx) => (
                        <span
                          key={`${st.regNo}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-900"
                        >
                          <span className="font-mono font-bold">{st.regNo}</span>
                          <span>{st.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
