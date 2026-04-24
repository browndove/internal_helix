/**
 * EXAMPLE: Next.js App Router — forward analytics to your API.
 * Copy to: src/app/api/proxy/analytics/route.ts
 * Adjust URL + auth headers to match your backend.
 */

// import { NextRequest, NextResponse } from 'next/server';
// import { getProxyHeaders } from '@/lib/proxy-auth';
// import { API_BASE_URL } from '@/lib/config';
//
// export async function GET(req: NextRequest) {
//   const { search } = new URL(req.url);
//   const url = `${API_BASE_URL}/api/v1/your-analytics-endpoint${search}`;
//   const res = await fetch(url, {
//     headers: { ...getProxyHeaders(req) },
//     cache: 'no-store',
//   });
//   const text = await res.text();
//   return new NextResponse(text, {
//     status: res.status,
//     headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/json' },
//   });
// }

export {};
