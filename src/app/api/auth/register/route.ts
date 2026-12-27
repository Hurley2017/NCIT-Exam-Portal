import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      error:
        'Public registration is disabled. Please contact the institute administrator for your login credentials.',
    },
    { status: 403 }
  );
}
