import { NextResponse } from 'next/server';
import { getStorageMode, getStore } from '@/lib/store';

export async function GET() {
  const store = await getStore();
  return NextResponse.json(
    {
      status: 'ok',
      storage: getStorageMode(),
      examsCount: store.exams.length,
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
