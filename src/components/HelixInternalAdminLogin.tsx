'use client';

import { useState, useLayoutEffect, useCallback, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { API_ENDPOINTS } from '@/lib/config';
import { warmRolesPageCache } from '@/lib/rolesAdminCache';
import { MacVibrancyToast, MacVibrancyToastPortal } from '@/components/MacVibrancyToast';

const WIDE_BREAKPOINT = 900;

export default function HelixInternalAdminLogin() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [isWide, setIsWide] = useState(false);

    const updateWide = useCallback(() => {
        if (typeof window === 'undefined') return;
        setIsWide(window.innerWidth >= WIDE_BREAKPOINT);
    }, []);

    useLayoutEffect(() => {
        updateWide();
        window.addEventListener('resize', updateWide);
        return () => window.removeEventListener('resize', updateWide);
    }, [updateWide]);

    useLayoutEffect(() => {
        router.prefetch('/platform');
    }, [router]);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3000);
    };

    const handleLogin = async () => {
        setError('');
        if (!email.trim() || !password) {
            setError('Enter your email and password.');
            showToast('Enter your email and password.', 'error');
            return;
        }
        setLoading(true);
        try {
            const res = await fetch(API_ENDPOINTS.INTERNAL_ADMIN_LOGIN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ email: email.trim(), password }),
            });
            const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
            if (!res.ok) {
                const msg = data.message || data.error || 'Sign-in failed';
                setError(msg);
                showToast(msg, 'error');
                setLoading(false);
                return;
            }
            showToast('Signed in', 'success');
            void fetch(API_ENDPOINTS.AUTH_ME, { credentials: 'include' }).catch(() => null);
            warmRolesPageCache();
            if (typeof window !== 'undefined') {
                window.location.assign('/platform');
            } else {
                router.replace('/platform');
            }
        } catch (err) {
            const errMsg = err instanceof Error ? err.message : 'Network error. Please try again.';
            setError(errMsg);
            showToast(errMsg, 'error');
        } finally {
            setLoading(false);
        }
    };

    const formWrapPadding: CSSProperties = isWide
        ? { padding: '32px 40px 32px' }
        : { padding: '24px 20px 32px' };

    return (
        <div
            className="fade-in"
            style={{
                minHeight: '100vh',
                width: '100%',
                display: 'flex',
                flexDirection: isWide ? 'row' : 'column',
                overflow: 'hidden',
                color: 'var(--text-primary)',
                background: 'var(--bg-900)',
            }}
        >
            {/* Brand column — desktop */}
            {isWide && (
                <div
                    style={{
                        position: 'relative',
                        width: '44%',
                        minWidth: 280,
                        maxWidth: 480,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        padding: 48,
                        background: 'linear-gradient(168deg, #04080f 0%, #0f1f32 38%, #182e4a 72%, #0a1018 100%)',
                    }}
                >
                    <div
                        style={{
                            position: 'absolute',
                            inset: 0,
                            pointerEvents: 'none',
                            opacity: 0.07,
                            backgroundImage:
                                'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
                            backgroundSize: '28px 28px',
                        }}
                    />
                    <div style={{ position: 'relative' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28 }}>
                            <div
                                style={{
                                    display: 'flex',
                                    width: 48,
                                    height: 48,
                                    borderRadius: 14,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    overflow: 'hidden',
                                    boxShadow: '0 0 0 1px rgba(255,255,255,0.1), 0 12px 32px rgba(0,0,0,0.45)',
                                }}
                            >
                                <img
                                    src="/helix-logo.png"
                                    alt="Helix"
                                    width={48}
                                    height={48}
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                />
                            </div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: '0.22em',
                                    textTransform: 'uppercase',
                                    color: 'rgba(200, 215, 235, 0.7)',
                                }}
                            >
                                Platform
                            </div>
                        </div>
                        <h1
                            style={{
                                margin: 0,
                                fontSize: 'clamp(1.75rem, 3vw, 2.2rem)',
                                fontWeight: 800,
                                letterSpacing: '-0.03em',
                                lineHeight: 1.15,
                                color: '#f0f4fa',
                            }}
                        >
                            Helix Internal
                            <br />
                            <span style={{ color: 'rgba(125, 200, 255, 0.95)' }}>Admin</span>
                        </h1>
                        <p
                            style={{
                                margin: '20px 0 0',
                                maxWidth: 360,
                                fontSize: 14,
                                lineHeight: 1.6,
                                color: 'rgba(200, 215, 235, 0.7)',
                            }}
                        >
                            Internal and development access only. Create facility accounts and manage the platform.
                            Password sign-in; no one-time code.
                        </p>
                    </div>
                    <p style={{ position: 'relative', margin: 0, fontSize: 11, color: 'rgba(180, 200, 230, 0.45)' }}>
                        Isolated from hospital app users
                    </p>
                </div>
            )}

            {/* Form column */}
            <div
                style={{
                    flex: 1,
                    minHeight: isWide ? '100vh' : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxSizing: 'border-box',
                    ...formWrapPadding,
                    background:
                        'radial-gradient(90% 70% at 15% 20%, rgba(30, 58, 95, 0.12) 0%, transparent 60%), var(--bg-900)',
                }}
            >
                <div style={{ width: '100%', maxWidth: 400, boxSizing: 'border-box' }}>
                    {!isWide && (
                        <div
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                marginBottom: 24,
                            }}
                        >
                            <div
                                style={{
                                    width: 44,
                                    height: 44,
                                    borderRadius: 12,
                                    overflow: 'hidden',
                                    marginBottom: 10,
                                }}
                            >
                                <img
                                    src="/helix-logo.png"
                                    alt="Helix"
                                    width={44}
                                    height={44}
                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                />
                            </div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: '0.2em',
                                    textTransform: 'uppercase',
                                    color: 'var(--text-muted)',
                                }}
                            >
                                Helix
                            </div>
                            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>
                                Internal Admin
                            </div>
                        </div>
                    )}

                    {isWide && (
                        <div style={{ textAlign: 'left', marginBottom: 20 }}>
                            <h2
                                style={{
                                    margin: '0 0 8px',
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: '0.2em',
                                    textTransform: 'uppercase',
                                    color: 'var(--text-muted)',
                                }}
                            >
                                Sign in
                            </h2>
                            <p
                                style={{
                                    margin: 0,
                                    fontSize: 15,
                                    fontWeight: 600,
                                    color: 'var(--text-primary)',
                                }}
                            >
                                Helix Internal Admin
                            </p>
                        </div>
                    )}

                    <div
                        style={{
                            background: 'var(--surface-card)',
                            border: '1px solid var(--border-default)',
                            borderRadius: 'var(--radius-xl)',
                            padding: '32px 28px',
                            boxShadow: '0 0 0 1px rgba(0,0,0,0.04), 0 24px 50px -24px rgba(0,0,0,0.2)',
                            boxSizing: 'border-box',
                        }}
                    >
                        <div
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                marginBottom: 20,
                                padding: '6px 12px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 600,
                                letterSpacing: '0.04em',
                                color: 'var(--helix-primary)',
                                background: 'rgba(30, 58, 95, 0.1)',
                                border: '1px solid rgba(30, 58, 95, 0.22)',
                            }}
                        >
                            <span className="material-icons-round" style={{ fontSize: 14 }}>
                                lock
                            </span>
                            Password only · no OTP
                        </div>

                        {error && (
                            <div
                                style={{
                                    padding: '10px 14px',
                                    borderRadius: 'var(--radius-md)',
                                    background: 'var(--critical-bg)',
                                    border: '1px solid rgba(140,90,94,0.2)',
                                    marginBottom: 16,
                                    fontSize: 13,
                                    color: 'var(--critical)',
                                    fontWeight: 500,
                                }}
                            >
                                {error}
                            </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <div>
                                <label className="label" htmlFor="internal-email" style={{ marginBottom: 6 }}>
                                    Email
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <span
                                        className="material-icons-round"
                                        style={{
                                            position: 'absolute',
                                            left: 12,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            fontSize: 16,
                                            color: 'var(--text-muted)',
                                        }}
                                    >
                                        mail
                                    </span>
                                    <input
                                        id="internal-email"
                                        className="input"
                                        type="email"
                                        value={email}
                                        onChange={e => setEmail(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleLogin()}
                                        autoComplete="username"
                                        style={{ paddingLeft: 36, paddingRight: 13, width: '100%' }}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="label" htmlFor="internal-password" style={{ marginBottom: 6 }}>
                                    Password
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <span
                                        className="material-icons-round"
                                        style={{
                                            position: 'absolute',
                                            left: 12,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            fontSize: 16,
                                            color: 'var(--text-muted)',
                                        }}
                                    >
                                        key
                                    </span>
                                    <input
                                        id="internal-password"
                                        className="input"
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleLogin()}
                                        autoComplete="current-password"
                                        style={{ paddingLeft: 36, paddingRight: 42, width: '100%' }}
                                    />
                                    <button
                                        type="button"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        onClick={() => setShowPassword(p => !p)}
                                        style={{
                                            position: 'absolute',
                                            right: 10,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            border: 'none',
                                            background: 'transparent',
                                            color: 'var(--text-muted)',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            padding: 0,
                                        }}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: 18 }}>
                                            {showPassword ? 'visibility_off' : 'visibility'}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            <button
                                type="button"
                                className="btn btn-primary"
                                style={{
                                    width: '100%',
                                    justifyContent: 'center',
                                    padding: '11px',
                                    fontSize: 14,
                                    marginTop: 4,
                                    opacity: loading ? 0.7 : 1,
                                }}
                                onClick={handleLogin}
                                disabled={loading}
                            >
                                {loading ? 'Signing in...' : 'Sign in to dashboard'}
                                {!loading && <span className="material-icons-round" style={{ fontSize: 16 }}>arrow_forward</span>}
                            </button>
                        </div>
                    </div>

                    <p
                        style={{
                            textAlign: 'center',
                            fontSize: 10.5,
                            color: 'var(--text-disabled)',
                            marginTop: 20,
                        }}
                    >
                        &copy; {new Date().getFullYear()} Blvcksapphire Company Ltd
                    </p>
                </div>
            </div>

            {toast && (
                <MacVibrancyToastPortal>
                    <MacVibrancyToast
                        message={toast.message}
                        variant={toast.type === 'error' ? 'error' : 'success'}
                        dismissible={false}
                    />
                </MacVibrancyToastPortal>
            )}
        </div>
    );
}
