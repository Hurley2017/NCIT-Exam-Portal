import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { LandingContent } from '@/components/LandingContent';

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect(user.role === 'teacher' ? '/teacher' : '/student');
  }

  return <LandingContent />;
}
