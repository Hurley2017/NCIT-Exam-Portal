import { redirect, notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { ExamBuilder } from '@/components/ExamBuilder';

export default async function EditExamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect('/login?role=teacher');
  if (user.role !== 'teacher') redirect('/student');

  const { id } = await params;
  const store = await getStore();
  const exam = store.exams.find((e) => e.id === id && e.teacherId === user.id);
  if (!exam) notFound();

  return <ExamBuilder mode="edit" initialExam={exam} />;
}
