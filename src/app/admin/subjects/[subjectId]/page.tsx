'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  FileQuestion,
  Paperclip,
  Edit3,
  X,
  Save,
} from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';
import { ConfirmModal } from '@/components/ConfirmModal';
import { useToast } from '@/components/ToastProvider';
import { useLanguage } from '@/components/LanguageProvider';
import type { BankQuestion, Course, Subject } from '@/lib/ems-types';

export default function AdminSubjectQuestionBankPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = use(params);
  const { notify } = useToast();
  const { t } = useLanguage();

  const [subject, setSubject] = useState<Subject | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [tab, setTab] = useState<'MCQ' | 'PRACTICAL'>('MCQ');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add MCQ draft
  const [mcqPrompt, setMcqPrompt] = useState('');
  const [mcqMarks, setMcqMarks] = useState(5);
  const [mcqOptions, setMcqOptions] = useState([
    { id: 'a', text: '' },
    { id: 'b', text: '' },
    { id: 'c', text: '' },
    { id: 'd', text: '' },
  ]);
  const [correctOptionId, setCorrectOptionId] = useState('a');

  // Inline Edit MCQ draft
  const [editingMcqId, setEditingMcqId] = useState<string | null>(null);
  const [editMcqPrompt, setEditMcqPrompt] = useState('');
  const [editMcqMarks, setEditMcqMarks] = useState(5);
  const [editMcqOptions, setEditMcqOptions] = useState<Array<{ id: string; text: string }>>([]);
  const [editMcqCorrect, setEditMcqCorrect] = useState('a');

  // Add Practical draft
  const [pracPrompt, setPracPrompt] = useState('');
  const [pracMarks, setPracMarks] = useState(25);
  const [pracFile, setPracFile] = useState<File | null>(null);

  // Inline Edit Practical draft
  const [editingPracId, setEditingPracId] = useState<string | null>(null);
  const [editPracPrompt, setEditPracPrompt] = useState('');
  const [editPracMarks, setEditPracMarks] = useState(25);
  const [editPracFile, setEditPracFile] = useState<File | null>(null);
  const [editRemoveAttachment, setEditRemoveAttachment] = useState(false);
  const [pendingDeleteQ, setPendingDeleteQ] = useState<BankQuestion | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/subjects/${subjectId}`);
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/login?role=teacher';
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setSubject(data.subject);
        setCourse(data.course);
        setQuestions(data.questions || []);
        if (data.subject?.examMode === 'practical') setTab('PRACTICAL');
        else if (data.subject?.examMode === 'theory') setTab('MCQ');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  async function handleAddMcq(e: React.FormEvent) {
    e.preventDefault();
    const filled = mcqOptions.filter((o) => o.text.trim());
    if (!mcqPrompt.trim() || filled.length < 2) {
      notify('Enter a prompt and at least 2 options.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/subjects/${subjectId}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'MCQ',
          prompt: mcqPrompt,
          marks: Number(mcqMarks),
          options: filled,
          correctOptionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not add MCQ.', 'error');
        return;
      }
      setQuestions((prev) => [...prev, data.question]);
      setMcqPrompt('');
      setMcqOptions([
        { id: 'a', text: '' },
        { id: 'b', text: '' },
        { id: 'c', text: '' },
        { id: 'd', text: '' },
      ]);
      setCorrectOptionId('a');
      notify('MCQ added to subject question bank.', 'success');
    } finally {
      setSaving(false);
    }
  }

  function startEditMcq(q: BankQuestion) {
    setEditingMcqId(q.id);
    setEditMcqPrompt(q.prompt);
    setEditMcqMarks(q.marks);
    const existingOpts = q.options && q.options.length > 0 ? q.options : [
      { id: 'a', text: '' },
      { id: 'b', text: '' },
    ];
    setEditMcqOptions(existingOpts.map((o) => ({ ...o })));
    setEditMcqCorrect(q.correctOptionId || existingOpts[0].id);
  }

  async function saveEditMcq(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMcqId) return;
    const filled = editMcqOptions.filter((o) => o.text.trim());
    if (!editMcqPrompt.trim() || filled.length < 2) {
      notify('Prompt and at least 2 filled options are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/questions/${editingMcqId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: editMcqPrompt,
          marks: Number(editMcqMarks),
          options: filled,
          correctOptionId: editMcqCorrect,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not update MCQ.', 'error');
        return;
      }
      setQuestions((prev) =>
        prev.map((q) => (q.id === editingMcqId ? data.question : q))
      );
      setEditingMcqId(null);
      notify('MCQ updated.', 'success');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPractical(e: React.FormEvent) {
    e.preventDefault();
    if (!pracPrompt.trim()) {
      notify('Enter practical instructions or question text.', 'error');
      return;
    }
    if (pracFile && pracFile.size > 10 * 1024 * 1024) {
      notify('File exceeds 10 MB maximum size.', 'error');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('prompt', pracPrompt);
      form.append('marks', String(pracMarks));
      if (pracFile) form.append('file', pracFile);

      const res = await fetch(`/api/admin/subjects/${subjectId}/questions`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not add practical assignment.', 'error');
        return;
      }
      setQuestions((prev) => [...prev, data.question]);
      setPracPrompt('');
      setPracFile(null);
      notify('Practical / assignment added.', 'success');
    } finally {
      setSaving(false);
    }
  }

  function startEditPractical(q: BankQuestion) {
    setEditingPracId(q.id);
    setEditPracPrompt(q.prompt);
    setEditPracMarks(q.marks);
    setEditPracFile(null);
    setEditRemoveAttachment(false);
  }

  async function saveEditPractical(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPracId) return;
    if (!editPracPrompt.trim()) {
      notify('Practical prompt is required.', 'error');
      return;
    }
    if (editPracFile && editPracFile.size > 10 * 1024 * 1024) {
      notify('File exceeds 10 MB maximum size.', 'error');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('prompt', editPracPrompt);
      form.append('marks', String(editPracMarks));
      if (editPracFile) form.append('file', editPracFile);
      if (editRemoveAttachment) form.append('removeAttachment', 'true');

      const res = await fetch(`/api/admin/questions/${editingPracId}`, {
        method: 'PUT',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not update practical item.', 'error');
        return;
      }
      setQuestions((prev) =>
        prev.map((q) => (q.id === editingPracId ? data.question : q))
      );
      setEditingPracId(null);
      notify('Practical assignment updated.', 'success');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteQuestion() {
    if (!pendingDeleteQ) return;
    const res = await fetch(`/api/admin/questions/${pendingDeleteQ.id}`, { method: 'DELETE' });
    if (res.ok) {
      setQuestions((prev) => prev.filter((item) => item.id !== pendingDeleteQ.id));
      notify('Question deleted.', 'info');
      setPendingDeleteQ(null);
    } else {
      const errData = await res.json().catch(() => ({}));
      notify(errData.error || 'Could not delete question.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading...
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <p className="text-red-600">Subject not found.</p>
      </div>
    );
  }

  const mcqs = questions.filter((q) => q.type === 'MCQ');
  const practicals = questions.filter((q) => q.type === 'PRACTICAL');

  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex items-start gap-3">
        <Link
          href={course ? `/admin/courses/${course.id}` : '/admin'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <p className="font-mono text-xs font-bold text-ncit-blue">
            {course?.code} • {subject.code}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-ncit-navy">
            {subject.name} — {t('questionBank')}
          </h1>
          <p className="text-xs text-slate-500">
            {mcqs.length} MCQ • {practicals.length} {t('practical')}
          </p>
        </div>
      </div>

      <AdminNav />

      {/* Tabs (respect subject examMode) */}
      {(subject.examMode === 'both' || !subject.examMode) ? (
        <div className="mb-6 grid grid-cols-2 gap-2 max-w-md rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('MCQ')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold ${
              tab === 'MCQ' ? 'bg-white text-ncit-blue shadow-sm' : 'text-slate-600'
            }`}
          >
            <FileQuestion className="h-4 w-4" />
            {t('theoryMcqs')} ({mcqs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('PRACTICAL')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold ${
              tab === 'PRACTICAL' ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Paperclip className="h-4 w-4" />
            {t('practical')} ({practicals.length})
          </button>
        </div>
      ) : (
        <div className="mb-5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              subject.examMode === 'theory'
                ? 'bg-sky-100 text-sky-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {subject.examMode === 'theory' ? 'Theory Only Paper' : 'Practical Only Paper'}
          </span>
        </div>
      )}

      {subject.canEdit === false && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          Read-Only Question Bank — Only the owning teacher or Admin can add, edit, or delete questions here.
        </div>
      )}

      {tab === 'MCQ' ? (
        <div className="space-y-6">
          {subject.canEdit !== false && (
          <form
            onSubmit={handleAddMcq}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-ncit-navy">{t('addNewMcq')}</h2>
            <textarea
              rows={2}
              required
              value={mcqPrompt}
              onChange={(e) => setMcqPrompt(e.target.value)}
              placeholder="Enter multiple-choice question..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid gap-2.5 sm:grid-cols-2">
              {mcqOptions.map((opt, idx) => (
                <div key={opt.id} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correctOpt"
                    checked={correctOptionId === opt.id}
                    onChange={() => setCorrectOptionId(opt.id)}
                    className="h-4 w-4 text-emerald-600"
                    title="Correct answer"
                  />
                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) =>
                      setMcqOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o))
                      )
                    }
                    placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                {t('marks')}:
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={mcqMarks}
                  onChange={(e) => setMcqMarks(Number(e.target.value))}
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {t('addMcqBtn')}
              </button>
            </div>
          </form>
          )}

          <div className="space-y-3">
            {mcqs.map((q, idx) =>
              editingMcqId === q.id ? (
                <form
                  key={q.id}
                  onSubmit={saveEditMcq}
                  className="rounded-2xl border-2 border-ncit-blue/40 bg-blue-50/30 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ncit-navy">
                      {t('editMcq')} #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingMcqId(null)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={editMcqPrompt}
                    onChange={(e) => setEditMcqPrompt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    {editMcqOptions.map((opt, oIdx) => (
                      <div key={opt.id} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`edit_correct_${q.id}`}
                          checked={editMcqCorrect === opt.id}
                          onChange={() => setEditMcqCorrect(opt.id)}
                          className="h-4 w-4 text-emerald-600"
                        />
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) =>
                            setEditMcqOptions((prev) =>
                              prev.map((o, i) =>
                                i === oIdx ? { ...o, text: e.target.value } : o
                              )
                            )
                          }
                          className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                      {t('marks')}:
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={editMcqMarks}
                        onChange={(e) => setEditMcqMarks(Number(e.target.value))}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMcqId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        {t('cancel')}
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg bg-ncit-blue px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-ncit-blue-dark disabled:opacity-60"
                      >
                        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        {t('saveMcq')}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-slate-900 text-sm">
                      {idx + 1}. {q.prompt}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded bg-ncit-blue/10 px-2 py-0.5 text-xs font-bold text-ncit-blue">
                        {q.marks}m
                      </span>
                      {q.canEdit !== false && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditMcq(q)}
                            className="rounded p-1 text-slate-600 hover:bg-slate-100"
                            title={t('edit')}
                            aria-label={`Edit question ${idx + 1}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteQ(q)}
                            className="rounded p-1 text-red-500 hover:bg-red-50"
                            title={t('deleteLabel')}
                            aria-label={`Delete question ${idx + 1}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {q.options?.map((o) => {
                      const correct = o.id === q.correctOptionId;
                      return (
                        <div
                          key={o.id}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                            correct
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {correct && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                          <span>{o.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {subject.canEdit !== false && (
          <form
            onSubmit={handleAddPractical}
            className="rounded-2xl border border-amber-200 bg-white p-5 space-y-4"
          >
            <h2 className="text-base font-bold text-ncit-navy">
              {t('addPracticalTitle')}
            </h2>
            <textarea
              rows={3}
              required
              value={pracPrompt}
              onChange={(e) => setPracPrompt(e.target.value)}
              placeholder="Enter practical task or assignment prompt..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid gap-4 sm:grid-cols-2 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  PDF, Word, Excel, Image (max 10 MB)
                </label>
                <label className="mt-1 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 cursor-pointer hover:bg-slate-100">
                  <Upload className="h-4 w-4 text-ncit-blue shrink-0" />
                  <span className="truncate">
                    {pracFile ? pracFile.name : t('clickSelectFile')}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => setPracFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  {t('marks')}:
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={pracMarks}
                    onChange={(e) => setPracMarks(Number(e.target.value))}
                    className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {t('addPracticalBtn')}
                </button>
              </div>
            </div>
          </form>
          )}

          <div className="space-y-3">
            {practicals.map((q, idx) =>
              editingPracId === q.id ? (
                <form
                  key={q.id}
                  onSubmit={saveEditPractical}
                  className="rounded-2xl border-2 border-amber-400 bg-amber-50/40 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900">
                      {t('editPracticalTitle')} #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingPracId(null)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={editPracPrompt}
                    onChange={(e) => setEditPracPrompt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-white px-3 py-2 text-xs text-slate-600 cursor-pointer hover:bg-amber-50">
                      <Upload className="h-4 w-4 text-amber-700 shrink-0" />
                      <span className="truncate">
                        {editPracFile
                          ? editPracFile.name
                          : q.attachmentName
                          ? `${t('keepExistingFile')} (${q.attachmentName})`
                          : t('clickSelectFile')}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => {
                          setEditPracFile(e.target.files?.[0] || null);
                          setEditRemoveAttachment(false);
                        }}
                        className="hidden"
                      />
                    </label>
                    {q.attachmentPathname && !editPracFile && (
                      <label className="inline-flex items-center gap-2 text-xs text-red-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editRemoveAttachment}
                          onChange={(e) => setEditRemoveAttachment(e.target.checked)}
                          className="h-3.5 w-3.5 rounded text-red-600"
                        />
                        {t('removeAttachment')}
                      </label>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                      {t('marks')}:
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={editPracMarks}
                        onChange={(e) => setEditPracMarks(Number(e.target.value))}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPracId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        {t('cancel')}
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        {t('savePractical')}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div
                  key={q.id}
                  className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-slate-900 text-sm whitespace-pre-wrap">
                      P{idx + 1}. {q.prompt}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded bg-amber-200/70 px-2 py-0.5 text-xs font-bold text-amber-900">
                        {q.marks}m
                      </span>
                      {q.canEdit !== false && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditPractical(q)}
                            className="rounded p-1 text-slate-600 hover:bg-amber-100"
                            title={t('edit')}
                            aria-label={`Edit practical ${idx + 1}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteQ(q)}
                            className="rounded p-1 text-red-500 hover:bg-red-50"
                            title={t('deleteLabel')}
                            aria-label={`Delete practical ${idx + 1}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {q.attachmentPathname &&
                    (q.canEdit !== false ? (
                      <a
                        href={`/api/files/question/${q.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ncit-blue hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {q.attachmentName || t('downloadQuestionPaper')}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500">
                        <Paperclip className="h-3.5 w-3.5" />
                        {q.attachmentName || 'Attachment (owner/admin only)'}
                      </span>
                    ))}
                </div>
              )
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDeleteQ)}
        title="Delete Question?"
        description="Are you sure you want to delete this question from the question bank? This action cannot be undone."
        confirmLabel="Delete Question"
        tone="danger"
        onCancel={() => setPendingDeleteQ(null)}
        onConfirm={confirmDeleteQuestion}
      />
    </div>
  );
}
