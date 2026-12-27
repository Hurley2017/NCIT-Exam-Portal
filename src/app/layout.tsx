import type { Metadata, Viewport } from 'next';
import { Inter, Noto_Sans_Bengali } from 'next/font/google';
import './globals.css';
import { getSessionUser } from '@/lib/auth';
import { Navbar } from '@/components/Navbar';
import { ToastProvider } from '@/components/ToastProvider';
import { LanguageProvider } from '@/components/LanguageProvider';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const notoBengali = Noto_Sans_Bengali({
  subsets: ['bengali'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-bengali',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1f2462',
};

export const metadata: Metadata = {
  title: 'NCIT Exam Portal — National Career Institute of Technology',
  description:
    'Central online examination system for National Career Institute of Technology (NCIT).',
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/ncit-icon.png', sizes: '256x256', type: 'image/png' },
    ],
    shortcut: '/favicon-32x32.png',
    apple: '/apple-icon.png',
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  return (
    <html lang="en" className={`${inter.variable} ${notoBengali.variable}`}>
      <body className="min-h-screen overflow-x-hidden font-sans antialiased flex flex-col bg-slate-50 text-slate-900">
        <LanguageProvider>
          <ToastProvider>
            <Navbar user={user} />
            <main className="flex-1 w-full min-w-0">{children}</main>
          </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
