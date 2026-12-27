import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { ExamBuilder } from '@/components/ExamBuilder';

export default async function NewExamPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?role=teacher');
  if (user.role !== 'teacher' && user.role !== 'admin') redirect('/student');

  return <ExamBuilder mode="create" />;
}
