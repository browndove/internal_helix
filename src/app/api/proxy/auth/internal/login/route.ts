import { NextRequest, NextResponse } from 'next/server';
import { API_BASE_URL } from '@/lib/config';

function extractAccessToken(payload: unknown): string | undefined {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return undefined;
    const root = payload as Record<string, unknown>;
    const direct = root.access_token ?? root.accessToken ?? root.token;
    if (typeof direct === 'string' && direct.trim()) return direct.trim();

    const nested = root.data ?? root.result ?? root.payload ?? root.user;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        const n = nested as Record<string, unknown>;
        const t = n.access_token ?? n.accessToken ?? n.token;
        if (typeof t === 'string' && t.trim()) return t.trim();
    }
    return undefined;
}

export async function POST(req: NextRequest) {
    const url = `${API_BASE_URL}/api/v1/auth/internal/login`;
    console.log('[proxy internal/login] Forwarding to:', url);

    try {
        const body = await req.json();

        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15000),
        });

        const text = await res.text();
        console.log('[proxy internal/login] Backend status:', res.status, 'body preview:', text.substring(0, 300));

        let data: unknown;
        try {
            data = text ? JSON.parse(text) : {};
        } catch {
            console.error('[proxy internal/login] Backend returned non-JSON. Status:', res.status);
            return NextResponse.json(
                {
                    error: 'Backend returned invalid response',
                    details: text.substring(0, 200),
                    hint: res.status >= 500 ? 'Backend may be down or misconfigured. Check api.helixhealth.app.' : undefined,
                },
                { status: 502 }
            );
        }

        if (res.status >= 500) {
            console.error('[proxy internal/login] Backend 5xx:', res.status, data);
        }

        const response = NextResponse.json(data, { status: res.status });
        if (res.ok) {
            const accessToken = extractAccessToken(data);
            if (accessToken) {
                response.cookies.set('helix-session', accessToken, {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax',
                    path: '/',
                    maxAge: 60 * 60 * 8,
                });
            }
        }
        return response;
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const isTimeout = message.includes('abort') || message.includes('timeout');
        console.error('[proxy internal/login] Request failed:', message);
        return NextResponse.json(
            {
                error: isTimeout ? 'Backend request timed out' : 'Backend unreachable',
                details: message,
                hint: 'Ensure NEXT_PUBLIC_API_BASE_URL is set in .env.local and restart the dev server (npm run dev).',
            },
            { status: 502 }
        );
    }
}
