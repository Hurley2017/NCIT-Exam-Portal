import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-4 text-center space-y-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ncit-blue/10 text-ncit-blue">
        <SearchX className="h-8 w-8" />
      </div>
      <h1 className="text-3xl font-extrabold text-ncit-navy">Page Not Found</h1>
      <p className="text-sm text-slate-600">
        The exam, submission, or page you are looking for doesn&apos;t exist or may have been removed.
      </p>
      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-xl bg-ncit-blue px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Return Home
      </Link>
    </div>
  );
}
