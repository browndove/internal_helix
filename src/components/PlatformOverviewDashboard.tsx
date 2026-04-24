'use client';

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { API_ENDPOINTS } from '@/lib/config';
import { useAuth } from '@/lib/useAuth';
import CustomSelect from '@/components/CustomSelect';
import { formatPhoneByCountry, getPhoneCountryByCode, PHONE_COUNTRIES } from '@/lib/phone';
import { GHANA_REGION_OPTIONS } from '@/lib/ghanaRegions';

const METRICS_DAYS = 30;
const FETCH_CONCURRENCY = 6;
const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

/** `POST /api/v1/facilities` body — `subscription_type` must match API contract */
const SUBSCRIPTION_TYPE_OPTIONS = [
    { value: '6mo', label: '6 months' },
    { value: '1yr', label: '1 year' },
    { value: '2yr', label: '2 years' },
    { value: '3yr', label: '3 years' },
] as const;

const SUBSCRIPTION_SELECT_OPTIONS = SUBSCRIPTION_TYPE_OPTIONS.map(o => ({ label: o.label, value: o.value }));

type SubscriptionTypeValue = (typeof SUBSCRIPTION_TYPE_OPTIONS)[number]['value'];

const CREATE_FACILITY_EXAMPLE: {
    name: string;
    address: string;
    city: string;
    region: string;
    email: string;
    admin_email: string;
    primary_contact_first_name: string;
    primary_contact_last_name: string;
    primary_contact_email: string;
    external_messaging_enabled: boolean;
    subscription_type: SubscriptionTypeValue;
} = {
    name: '',
    address: '',
    city: '',
    region: '',
    email: '',
    admin_email: '',
    primary_contact_first_name: '',
    primary_contact_last_name: '',
    primary_contact_email: '',
    external_messaging_enabled: true,
    subscription_type: '1yr',
};

/** Build E.164; returns '' if no local digits (avoids sending bare +233). */
function e164FromLocalParts(local: string, countryCode: string): string {
    const d = String(local).replace(/\D/g, '');
    if (!d) return '';
    return formatPhoneByCountry(d, countryCode);
}

type CreateFacilityForm = typeof CREATE_FACILITY_EXAMPLE;

export type FacilityListItem = { id: string; name: string; code: string };

type UsageSnapshot = {
    total_messages: number;
    active_users_count: number;
    registered_staff_count: number;
    critical_messages: number;
    filled_roles: number;
    total_roles: number;
    escalation_rate_percent: number;
};

function parseFacilitiesList(data: unknown): FacilityListItem[] {
    const raw = Array.isArray(data)
        ? data
        : (data as Record<string, unknown> | null)?.items ??
          (data as Record<string, unknown> | null)?.data ??
          (data as Record<string, unknown> | null)?.facilities;
    if (!Array.isArray(raw)) return [];
    return raw
        .map((row, i) => {
            if (!row || typeof row !== 'object') return null;
            const r = row as Record<string, unknown>;
            const id = String(r.id ?? r.facility_id ?? r.facilityId ?? '').trim();
            if (!id) return null;
            const name = String(
                r.name ?? r.hospital_name ?? r.facility_name ?? `Facility ${i + 1}`
            ).trim();
            const code = String(r.facility_code ?? r.code ?? r.slug ?? '').trim() || '—';
            return { id, name, code };
        })
        .filter((x): x is FacilityListItem => Boolean(x));
}

function readNum(v: unknown): number {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
    return 0;
}

function parseUsagePayload(raw: unknown): UsageSnapshot {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return {
            total_messages: 0,
            active_users_count: 0,
            registered_staff_count: 0,
            critical_messages: 0,
            filled_roles: 0,
            total_roles: 0,
            escalation_rate_percent: 0,
        };
    }
    const m = raw as Record<string, unknown>;
    return {
        total_messages: readNum(m.total_messages),
        active_users_count: readNum(m.active_users_count),
        registered_staff_count: readNum(m.registered_staff_count),
        critical_messages: readNum(m.critical_messages),
        filled_roles: readNum(m.filled_roles),
        total_roles: readNum(m.total_roles),
        escalation_rate_percent: readNum(m.escalation_rate_percent),
    };
}

function greetingNameFromMe(data: unknown): string {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return 'there';
    const root = data as Record<string, unknown>;
    const u =
        (root.user && typeof root.user === 'object' ? (root.user as Record<string, unknown>) : null) ||
        (root.staff && typeof root.staff === 'object' ? (root.staff as Record<string, unknown>) : null) ||
        root;
    if (!u || typeof u !== 'object') return 'there';
    const rec = u as Record<string, unknown>;
    const first = String(rec.first_name ?? rec.firstName ?? '').trim();
    const last = String(rec.last_name ?? rec.lastName ?? '').trim();
    if (first || last) return `${first} ${last}`.trim();
    const name = String(rec.name ?? rec.full_name ?? '').trim();
    if (name) return name.split(' ')[0] || name;
    const email = String(rec.email ?? root.email ?? '').trim();
    if (email && email.includes('@')) return email.split('@')[0] || 'there';
    return 'there';
}

function greetingByTime(): string {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
}

function todayLabel(): string {
    return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtK(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let i = 0;
    const pool = Math.min(Math.max(1, limit), Math.max(1, items.length));
    const workers = Array.from({ length: pool }, async () => {
        for (;;) {
            const idx = i++;
            if (idx >= items.length) return;
            results[idx] = await fn(items[idx]);
        }
    });
    await Promise.all(workers);
    return results;
}

function KpiCard({
    label,
    value,
    sub,
    icon,
    delay = 0,
}: {
    label: string;
    value: string;
    sub?: string;
    icon: string;
    delay?: number;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
            style={{
                position: 'relative',
                background: 'var(--surface-card)',
                borderRadius: 16,
                border: '1px solid var(--border-default)',
                padding: '20px 20px 18px',
                boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 12px 40px -16px rgba(15, 31, 50, 0.12)',
                overflow: 'hidden',
            }}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                    <div
                        style={{
                            fontSize: 11,
                            fontWeight: 600,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: 'var(--text-muted)',
                            marginBottom: 2,
                        }}
                    >
                        {label}
                    </div>
                    <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, color: 'var(--text-primary)' }}>
                        {value}
                    </div>
                </div>
                <div
                    style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(30, 58, 95, 0.08)',
                    }}
                >
                    <span className="material-icons-round" style={{ fontSize: 20, color: 'var(--helix-primary)' }}>
                        {icon}
                    </span>
                </div>
            </div>
            {sub && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{sub}</div>}
        </motion.div>
    );
}

const thBase: CSSProperties = {
    padding: '11px 14px',
    fontSize: 11.5,
    fontWeight: 500,
    letterSpacing: '0.02em',
    color: 'var(--text-disabled)',
    borderBottom: 'none',
    position: 'sticky',
    top: 0,
    zIndex: 2,
    background: 'linear-gradient(180deg, #fbfbfc 0%, #f4f6f9 100%)',
    verticalAlign: 'middle' as const,
};

const tdBase: CSSProperties = {
    padding: '12px 14px',
    fontSize: 13.5,
    lineHeight: 1.4,
    verticalAlign: 'middle' as const,
    color: 'var(--text-secondary)',
};

function HeaderBtn({
    label,
    active,
    dir,
    onClick,
    right,
}: {
    label: string;
    active: boolean;
    dir: 'asc' | 'desc';
    onClick: () => void;
    right?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={['platform-facility-header-btn', active ? 'platform-facility-header-btn--active' : ''].filter(Boolean).join(' ')}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                font: 'inherit',
                color: active ? 'var(--helix-primary)' : 'var(--text-disabled)',
                fontWeight: active ? 600 : 500,
                textTransform: 'none',
                letterSpacing: '0.01em',
                fontSize: 12.5,
                padding: 0,
                width: right ? '100%' : 'auto',
                justifyContent: right ? 'flex-end' : 'flex-start',
                transition: 'color 0.12s ease',
            }}
        >
            {label}
            {active && (
                <span
                    className="material-icons-round"
                    style={{ fontSize: 15, opacity: 0.55, color: 'var(--helix-primary)' }}
                >
                    {dir === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                </span>
            )}
        </button>
    );
}

export default function PlatformOverviewDashboard() {
    const router = useRouter();
    const { logout } = useAuth();
    const [authChecked, setAuthChecked] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [greetName, setGreetName] = useState('');
    const [userEmail, setUserEmail] = useState('');
    const [facilities, setFacilities] = useState<FacilityListItem[]>([]);
    const [perFacility, setPerFacility] = useState<Record<string, UsageSnapshot>>({});
    const [search, setSearch] = useState('');
    const [enteringId, setEnteringId] = useState<string | null>(null);
    const [addFacilityOpen, setAddFacilityOpen] = useState(false);
    const [createSubmitting, setCreateSubmitting] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);
    const [createForm, setCreateForm] = useState<CreateFacilityForm>(() => ({ ...CREATE_FACILITY_EXAMPLE }));
    const [contactPhoneCountry, setContactPhoneCountry] = useState('GH');
    const [contactPhoneLocal, setContactPhoneLocal] = useState('');
    const [primaryPhoneCountry, setPrimaryPhoneCountry] = useState('GH');
    const [primaryPhoneLocal, setPrimaryPhoneLocal] = useState('');
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [sortKey, setSortKey] = useState<'name' | 'code' | 'messages' | 'staff' | 'critical'>('name');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
    const [totals, setTotals] = useState({
        totalMessages: 0,
        activeUsers: 0,
        staff: 0,
        critical: 0,
        filled: 0,
        roles: 0,
        escWeightSum: 0,
        escLoad: 0,
    });

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return facilities;
        return facilities.filter(f => f.name.toLowerCase().includes(q) || f.code.toLowerCase().includes(q));
    }, [facilities, search]);

    const sortedRows = useMemo(() => {
        const rows = [...filtered];
        rows.sort((a, b) => {
            const sa = perFacility[a.id];
            const sb = perFacility[b.id];
            const dir = sortDir === 'asc' ? 1 : -1;
            if (sortKey === 'name' || sortKey === 'code') {
                const va = sortKey === 'name' ? a.name : a.code;
                const vb = sortKey === 'name' ? b.name : b.code;
                return dir * va.localeCompare(vb, undefined, { sensitivity: 'base' });
            }
            const na =
                sortKey === 'messages'
                    ? (sa?.total_messages ?? 0)
                    : sortKey === 'staff'
                      ? (sa?.registered_staff_count ?? 0)
                      : (sa?.critical_messages ?? 0);
            const nb =
                sortKey === 'messages'
                    ? (sb?.total_messages ?? 0)
                    : sortKey === 'staff'
                      ? (sb?.registered_staff_count ?? 0)
                      : (sb?.critical_messages ?? 0);
            if (na === nb) return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
            return dir * (na - nb);
        });
        return rows;
    }, [filtered, perFacility, sortKey, sortDir]);

    const totalRows = sortedRows.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize) || 1);
    const safePage = Math.min(page, totalPages - 1);
    const pageSlice = useMemo(() => {
        const start = safePage * pageSize;
        return sortedRows.slice(start, start + pageSize);
    }, [sortedRows, safePage, pageSize]);

    useEffect(() => {
        if (page !== safePage) setPage(safePage);
    }, [page, safePage]);

    const toggleSort = (key: typeof sortKey) => {
        if (key === sortKey) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
        else {
            setSortKey(key);
            setSortDir(key === 'name' || key === 'code' ? 'asc' : 'desc');
        }
        setPage(0);
    };

    const runLoad = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const [meRes, facRes] = await Promise.all([
                fetch(API_ENDPOINTS.AUTH_ME, { credentials: 'include' }),
                fetch(API_ENDPOINTS.FACILITIES, { credentials: 'include' }),
            ]);
            if (meRes.status === 401) {
                router.replace('/login');
                return;
            }
            if (meRes.ok) {
                const meJson: unknown = await meRes.json().catch(() => ({}));
                setGreetName(greetingNameFromMe(meJson));
                if (meJson && typeof meJson === 'object' && !Array.isArray(meJson)) {
                    const root = meJson as Record<string, unknown>;
                    const u = root.user;
                    const fromUser = u && typeof u === 'object' ? (u as Record<string, unknown>).email : undefined;
                    const e = (typeof root.email === 'string' && root.email) || (typeof fromUser === 'string' && fromUser) || '';
                    setUserEmail(e);
                }
            }

            if (!facRes.ok) {
                const t = await facRes.text();
                setLoadError(t || 'Could not load facilities.');
                setLoading(false);
                return;
            }
            const facData: unknown = await facRes.json().catch(() => null);
            const list = parseFacilitiesList(facData);
            setFacilities(list);

            const snips = await mapWithConcurrency(list, FETCH_CONCURRENCY, async f => {
                const url = `${API_ENDPOINTS.FACILITY_USAGE_METRICS(f.id)}?days=${METRICS_DAYS}`;
                const r = await fetch(url, { credentials: 'include' });
                if (!r.ok) return { id: f.id, u: parseUsagePayload(null) };
                const j: unknown = await r.json().catch(() => ({}));
                return { id: f.id, u: parseUsagePayload(j) };
            });
            const map: Record<string, UsageSnapshot> = {};
            let totalMessages = 0;
            let activeUsers = 0;
            let staff = 0;
            let critical = 0;
            let filled = 0;
            let roles = 0;
            let escWeightSum = 0;
            let escLoad = 0;
            for (const s of snips) {
                map[s.id] = s.u;
                totalMessages += s.u.total_messages;
                activeUsers += s.u.active_users_count;
                staff += s.u.registered_staff_count;
                critical += s.u.critical_messages;
                filled += s.u.filled_roles;
                roles += s.u.total_roles;
                const w = s.u.total_messages || 0;
                escLoad += w;
                escWeightSum += s.u.escalation_rate_percent * w;
            }
            setPerFacility(map);
            setTotals({
                totalMessages,
                activeUsers,
                staff,
                critical,
                filled,
                roles,
                escWeightSum,
                escLoad,
            });
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Failed to load overview.');
        } finally {
            setAuthChecked(true);
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        void runLoad();
    }, [runLoad]);

    useEffect(() => {
        setPage(0);
    }, [search]);

    useEffect(() => {
        setPage(0);
    }, [pageSize]);

    const roleFill = totals.roles > 0 ? Math.round((totals.filled / totals.roles) * 1000) / 10 : 0;
    const escAvg = totals.escLoad > 0 ? Math.round((totals.escWeightSum / totals.escLoad) * 10) / 10 : 0;
    const nFacilities = facilities.length;

    const countryOptions = useMemo(
        () => PHONE_COUNTRIES.map(c => ({ label: c.label, value: c.code })),
        []
    );
    const contactPhoneMeta = useMemo(() => getPhoneCountryByCode(contactPhoneCountry), [contactPhoneCountry]);
    const primaryPhoneMeta = useMemo(() => getPhoneCountryByCode(primaryPhoneCountry), [primaryPhoneCountry]);

    const openAddFacilityModal = useCallback(() => {
        setCreateForm({ ...CREATE_FACILITY_EXAMPLE });
        setContactPhoneCountry('GH');
        setContactPhoneLocal('');
        setPrimaryPhoneCountry('GH');
        setPrimaryPhoneLocal('');
        setCreateError(null);
        setAddFacilityOpen(true);
    }, []);

    const submitCreateFacility = useCallback(async () => {
        setCreateSubmitting(true);
        setCreateError(null);
        const contactE164 = e164FromLocalParts(contactPhoneLocal, contactPhoneCountry);
        const primaryE164 = e164FromLocalParts(primaryPhoneLocal, primaryPhoneCountry);
        const primaryFirst = createForm.primary_contact_first_name.trim();
        const primaryLast = createForm.primary_contact_last_name.trim();
        const primaryEm = createForm.primary_contact_email.trim();
        // Include flat snake_case, camelCase, and nested primary_contact — backends differ on which they read.
        const body: Record<string, unknown> = {
            name: createForm.name.trim(),
            address: createForm.address.trim(),
            city: createForm.city.trim(),
            contact_phone: contactE164,
            email: createForm.email.trim(),
            admin_email: createForm.admin_email.trim(),
            external_messaging_enabled: createForm.external_messaging_enabled,
            region: createForm.region.trim(),
            subscription_type: createForm.subscription_type,
            primary_contact_first_name: primaryFirst,
            primary_contact_last_name: primaryLast,
            primary_contact_email: primaryEm,
            primary_contact_phone: primaryE164,
            primaryContactFirstName: primaryFirst,
            primaryContactLastName: primaryLast,
            primaryContactEmail: primaryEm,
            primaryContactPhone: primaryE164,
            primary_contact: {
                first_name: primaryFirst,
                last_name: primaryLast,
                email: primaryEm,
                phone: primaryE164,
            },
        };
        if (!String(body.name || '')) {
            setCreateError('Facility name is required.');
            setCreateSubmitting(false);
            return;
        }
        try {
            const res = await fetch(API_ENDPOINTS.FACILITIES, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(body),
            });
            const text = await res.text();
            if (!res.ok) {
                let msg = text || 'Could not create facility';
                try {
                    const j = JSON.parse(text) as { message?: string; error?: string };
                    msg = j.message || j.error || msg;
                } catch {
                    /* keep msg */
                }
                setCreateError(msg);
                return;
            }
            setAddFacilityOpen(false);
            await runLoad();
        } catch (e) {
            setCreateError(e instanceof Error ? e.message : 'Request failed');
        } finally {
            setCreateSubmitting(false);
        }
    }, [createForm, runLoad, contactPhoneCountry, contactPhoneLocal, primaryPhoneCountry, primaryPhoneLocal]);

    useEffect(() => {
        if (!addFacilityOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setAddFacilityOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [addFacilityOpen]);

    const enterFacility = async (id: string) => {
        setEnteringId(id);
        try {
            const res = await fetch(API_ENDPOINTS.FACILITY_SELECT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ facility_id: id }),
            });
            if (res.ok) {
                if (typeof window !== 'undefined') {
                    window.location.assign(`/facility/${id}`);
                } else {
                    router.push(`/facility/${id}`);
                }
            } else {
                const t = await res.text();
                setLoadError(t || 'Could not open facility');
            }
        } finally {
            setEnteringId(null);
        }
    };

    if (!authChecked && !loading) return null;

    return (
        <div
            style={{
                minHeight: '100vh',
                background: 'linear-gradient(180deg, #e8ecf4 0%, #eef1f6 32%, #f0f2f6 100%)',
            }}
        >
            {/* Top bar */}
            <header
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 30,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 28px',
                    background: 'rgba(255,255,255,0.85)',
                    backdropFilter: 'blur(12px)',
                    borderBottom: '1px solid var(--border-default)',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            overflow: 'hidden',
                            boxShadow: '0 0 0 1px rgba(0,0,0,0.06)',
                        }}
                    >
                        <img src="/helix-logo.png" alt="" width={40} height={40} style={{ objectFit: 'cover' }} />
                    </div>
                    <div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                            Helix Platform
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Internal overview</div>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={openAddFacilityModal}
                        style={{
                            fontSize: 12,
                            color: 'var(--text-secondary)',
                            border: '1px solid rgba(15, 31, 50, 0.1)',
                            background: 'rgba(255,255,255,0.5)',
                        }}
                    >
                        <span className="material-icons-round" style={{ fontSize: 16, marginRight: 2, opacity: 0.75 }}>add</span>
                        Add facility
                    </button>
                    {userEmail && (
                        <div
                            style={{
                                fontSize: 12,
                                color: 'var(--text-muted)',
                                maxWidth: 200,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {userEmail}
                        </div>
                    )}
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                            void logout();
                        }}
                        style={{ fontSize: 12 }}
                    >
                        Sign out
                    </button>
                </div>
            </header>

            <div style={{ maxWidth: 1240, margin: '0 auto', padding: '32px 24px 60px' }}>
                {/* Hero */}
                <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    style={{
                        position: 'relative',
                        borderRadius: 20,
                        padding: '32px 32px 30px',
                        marginBottom: 32,
                        overflow: 'hidden',
                        background: 'linear-gradient(135deg, #0a1628 0%, #1e3a5f 48%, #0f1f3d 100%)',
                        color: '#fff',
                        boxShadow: '0 20px 50px -20px rgba(15, 31, 50, 0.45), 0 0 0 1px rgba(255,255,255,0.08) inset',
                    }}
                >
                    <div
                        style={{
                            position: 'absolute',
                            right: -20,
                            top: -40,
                            width: 200,
                            height: 200,
                            borderRadius: '50%',
                            background: 'radial-gradient(circle, rgba(120, 180, 255, 0.18) 0%, transparent 70%)',
                        }}
                    />
                    <div style={{ position: 'relative' }}>
                        <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', opacity: 0.7 }}>
                            {todayLabel()}
                        </div>
                        <h1
                            style={{
                                fontSize: 'clamp(1.5rem, 2.2vw, 1.9rem)',
                                fontWeight: 800,
                                margin: '10px 0 6px',
                                letterSpacing: '-0.03em',
                                lineHeight: 1.2,
                                /* globals.css h1 { color: var(--text-primary) } would win over parent color: #fff */
                                color: '#f8fafc',
                            }}
                        >
                            {greetingByTime()}, {greetName || 'there'}
                        </h1>
                        <p style={{ margin: 0, maxWidth: 520, fontSize: 15, lineHeight: 1.5, color: 'rgba(230, 240, 255, 0.8)' }}>
                            Network-wide performance for the last <strong style={{ color: '#fff' }}>{METRICS_DAYS} days</strong>.
                            Open any facility to manage staff, patients, and workflows.
                        </p>
                    </div>
                </motion.div>

                {loadError && (
                    <div
                        style={{
                            marginBottom: 20,
                            padding: '12px 16px',
                            borderRadius: 12,
                            background: 'var(--critical-bg)',
                            border: '1px solid rgba(140,90,94,0.25)',
                            color: 'var(--critical)',
                            fontSize: 13,
                        }}
                    >
                        {loadError}
                    </div>
                )}

                {loading && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 36 }}>
                        {Array.from({ length: 6 }, (_, k) => (
                            <div
                                key={k}
                                style={{ height: 120, borderRadius: 16, background: 'rgba(30,58,95,0.1)' }}
                            />
                        ))}
                    </div>
                )}

                {!loading && (
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                            gap: 16,
                            marginBottom: 40,
                        }}
                    >
                        <KpiCard
                            label="Facilities"
                            value={String(nFacilities)}
                            sub="In your network"
                            icon="domain"
                            delay={0}
                        />
                        <KpiCard
                            label="Messages (30d)"
                            value={fmtK(totals.totalMessages)}
                            sub="All facilities combined"
                            icon="chat"
                            delay={0.04}
                        />
                        <KpiCard
                            label="Registered staff"
                            value={fmtK(totals.staff)}
                            sub="Seats across the network"
                            icon="group"
                            delay={0.08}
                        />
                        <KpiCard
                            label="Critical messages"
                            value={fmtK(totals.critical)}
                            sub="Requiring fast attention"
                            icon="crisis_alert"
                            delay={0.12}
                        />
                        <KpiCard
                            label="Role fill rate"
                            value={totals.roles > 0 ? `${roleFill}%` : '—'}
                            sub={totals.roles > 0 ? `Filled ${fmtK(totals.filled)} of ${fmtK(totals.roles)} roles` : 'No role data'}
                            icon="task_alt"
                            delay={0.16}
                        />
                        <KpiCard
                            label="Escalation rate (avg.)"
                            value={totals.escLoad > 0 ? `${escAvg}%` : '—'}
                            sub="Weighted by message volume"
                            icon="trending_up"
                            delay={0.2}
                        />
                    </div>
                )}

                <section>
                    <div
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 16,
                            marginBottom: 18,
                        }}
                    >
                        <div>
                            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                                Facilities
                            </h2>
                            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                                Search, sort, and open a facility. Large lists are paginated so the page stays fast.
                            </p>
                        </div>
                        <div style={{ position: 'relative', minWidth: 220 }}>
                            <span
                                className="material-icons-round"
                                style={{
                                    position: 'absolute',
                                    left: 12,
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    fontSize: 16,
                                    color: 'var(--text-disabled)',
                                }}
                            >
                                search
                            </span>
                            <input
                                className="input"
                                type="search"
                                placeholder="Search by name or code"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                style={{ paddingLeft: 38, height: 40, fontSize: 13, background: '#fff' }}
                            />
                        </div>
                    </div>

                    {!loading && nFacilities === 0 && (
                        <div
                            style={{
                                textAlign: 'center',
                                padding: '48px 24px',
                                borderRadius: 16,
                                background: 'var(--surface-card)',
                                border: '1px dashed var(--border-default)',
                            }}
                        >
                            <p style={{ color: 'var(--text-muted)', fontSize: 15 }}>No facilities are visible for this account yet.</p>
                        </div>
                    )}

                    {!loading && nFacilities > 0 && filtered.length === 0 && (
                        <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 20 }}>No facilities match your search.</p>
                    )}

                    {!loading && totalRows > 0 && (
                        <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                            style={{
                                borderRadius: 14,
                                background: 'rgba(255,255,255,0.72)',
                                border: '1px solid rgba(15, 31, 50, 0.08)',
                                boxShadow: '0 1px 0 rgba(255,255,255,0.9) inset, 0 4px 24px -4px rgba(15, 31, 50, 0.08), 0 0 0 1px rgba(0,0,0,0.01)',
                                overflow: 'hidden',
                            }}
                        >
                            <div style={{ overflowX: 'auto', maxHeight: 'min(58vh, 520px)', overflowY: 'auto' }}>
                                <table
                                    className="platform-facility-table"
                                    style={{ width: '100%', minWidth: 720 }}
                                >
                                    <thead>
                                        <tr>
                                            <th style={{ textAlign: 'left', ...thBase, minWidth: 200 }}>
                                                <HeaderBtn
                                                    label="Facility"
                                                    active={sortKey === 'name'}
                                                    dir={sortDir}
                                                    onClick={() => toggleSort('name')}
                                                />
                                            </th>
                                            <th style={{ textAlign: 'left', width: 120, ...thBase }}>
                                                <HeaderBtn
                                                    label="Code"
                                                    active={sortKey === 'code'}
                                                    dir={sortDir}
                                                    onClick={() => toggleSort('code')}
                                                />
                                            </th>
                                            <th style={{ textAlign: 'right', width: 120, ...thBase }}>
                                                <HeaderBtn
                                                    label="30d msgs"
                                                    active={sortKey === 'messages'}
                                                    dir={sortDir}
                                                    onClick={() => toggleSort('messages')}
                                                    right
                                                />
                                            </th>
                                            <th style={{ textAlign: 'right', width: 100, ...thBase }}>
                                                <HeaderBtn
                                                    label="Staff"
                                                    active={sortKey === 'staff'}
                                                    dir={sortDir}
                                                    onClick={() => toggleSort('staff')}
                                                    right
                                                />
                                            </th>
                                            <th style={{ textAlign: 'right', width: 100, ...thBase }}>
                                                <HeaderBtn
                                                    label="Critical"
                                                    active={sortKey === 'critical'}
                                                    dir={sortDir}
                                                    onClick={() => toggleSort('critical')}
                                                    right
                                                />
                                            </th>
                                            <th
                                                style={{
                                                    textAlign: 'right',
                                                    width: 112,
                                                    ...thBase,
                                                    paddingRight: 16,
                                                    color: 'var(--text-disabled)',
                                                }}
                                            >
                                                <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: '0.02em' }}>Action</span>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pageSlice.map(f => {
                                            const s = perFacility[f.id];
                                            return (
                                                <tr key={f.id}>
                                                    <td style={tdBase}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                                            <div
                                                                style={{
                                                                    width: 30,
                                                                    height: 30,
                                                                    borderRadius: 9,
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    fontWeight: 700,
                                                                    fontSize: 12,
                                                                    color: 'var(--helix-primary)',
                                                                    background: 'rgba(30, 58, 95, 0.07)',
                                                                    boxShadow: '0 0 0 1px rgba(30, 58, 95, 0.06) inset',
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                {f.name.charAt(0).toUpperCase()}
                                                            </div>
                                                            <span
                                                                style={{
                                                                    fontWeight: 500,
                                                                    fontSize: 14,
                                                                    color: 'var(--text-primary)',
                                                                    letterSpacing: '-0.01em',
                                                                    overflow: 'hidden',
                                                                    textOverflow: 'ellipsis',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                            >
                                                                {f.name}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td
                                                        style={{
                                                            ...tdBase,
                                                            fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                                                            fontSize: 12,
                                                            color: 'var(--text-muted)',
                                                        }}
                                                    >
                                                        {f.code}
                                                    </td>
                                                    <td
                                                        style={{
                                                            ...tdBase,
                                                            textAlign: 'right',
                                                            fontVariantNumeric: 'tabular-nums',
                                                            color: 'var(--text-primary)',
                                                        }}
                                                    >
                                                        {fmtK(s?.total_messages ?? 0)}
                                                    </td>
                                                    <td
                                                        style={{
                                                            ...tdBase,
                                                            textAlign: 'right',
                                                            fontVariantNumeric: 'tabular-nums',
                                                            color: 'var(--text-primary)',
                                                        }}
                                                    >
                                                        {fmtK(s?.registered_staff_count ?? 0)}
                                                    </td>
                                                    <td
                                                        style={{
                                                            ...tdBase,
                                                            textAlign: 'right',
                                                            fontVariantNumeric: 'tabular-nums',
                                                            color: 'var(--text-primary)',
                                                        }}
                                                    >
                                                        {fmtK(s?.critical_messages ?? 0)}
                                                    </td>
                                                    <td
                                                        style={{ ...tdBase, textAlign: 'right' }}
                                                    >
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm platform-facility-enter"
                                                            disabled={Boolean(enteringId)}
                                                            onClick={() => void enterFacility(f.id)}
                                                            style={{
                                                                minWidth: 92,
                                                                justifyContent: 'center',
                                                                background: 'rgba(255,255,255,0.9)',
                                                                border: '1px solid rgba(30, 58, 95, 0.12)',
                                                                color: 'var(--helix-primary)',
                                                                fontWeight: 600,
                                                                fontSize: 12.5,
                                                                boxShadow: '0 1px 0 rgba(255,255,255,0.8) inset',
                                                                opacity: enteringId ? 0.5 : 1,
                                                                cursor: enteringId ? 'not-allowed' : 'pointer',
                                                            }}
                                                        >
                                                            {enteringId === f.id ? 'Opening…' : 'Enter'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <div
                                style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 12,
                                    padding: '10px 16px 12px',
                                    borderTop: '1px solid rgba(15, 31, 50, 0.07)',
                                    background: 'linear-gradient(180deg, #f8f9fb 0%, #f2f4f7 100%)',
                                    fontSize: 12.5,
                                    color: 'var(--text-muted)',
                                }}
                            >
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                                    <span>
                                        {totalRows === 0
                                            ? '0 facilities'
                                            : `Showing ${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, totalRows)} of ${totalRows.toLocaleString()}`}
                                    </span>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                        <span style={{ fontSize: 12 }}>Rows per page</span>
                                        <select
                                            className="input"
                                            value={pageSize}
                                            onChange={e => {
                                                setPageSize(Number(e.target.value));
                                            }}
                                            style={{ width: 80, height: 32, fontSize: 12, padding: '4px 8px' }}
                                        >
                                            {PAGE_SIZE_OPTIONS.map(n => (
                                                <option key={n} value={n}>
                                                    {n}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        disabled={safePage <= 0}
                                        onClick={() => setPage(0)}
                                    >
                                        First
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        disabled={safePage <= 0}
                                        onClick={() => setPage(p => Math.max(0, p - 1))}
                                    >
                                        Prev
                                    </button>
                                    <span style={{ minWidth: 100, textAlign: 'center', color: 'var(--text-primary)', fontWeight: 600 }}>
                                        {safePage + 1} / {totalPages}
                                    </span>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        disabled={safePage >= totalPages - 1}
                                        onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                                    >
                                        Next
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        disabled={safePage >= totalPages - 1}
                                        onClick={() => setPage(totalPages - 1)}
                                    >
                                        Last
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </section>
            </div>

            {addFacilityOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="add-facility-title"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20,
                        background: 'rgba(12, 20, 32, 0.38)',
                        backdropFilter: 'blur(5px)',
                    }}
                    onClick={e => {
                        if (e.target === e.currentTarget) setAddFacilityOpen(false);
                    }}
                >
                    <div
                        style={{
                            width: '100%',
                            maxWidth: 700,
                            maxHeight: 'min(92vh, 880px)',
                            overflow: 'auto',
                            background: 'var(--surface-card)',
                            borderRadius: 16,
                            border: '1px solid rgba(15, 31, 50, 0.1)',
                            boxShadow: '0 24px 64px -16px rgba(15, 31, 50, 0.2), 0 0 0 1px rgba(0,0,0,0.04)',
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                    <form
                        onSubmit={e => {
                            e.preventDefault();
                            void submitCreateFacility();
                        }}
                    >
                        <div
                            style={{
                                position: 'sticky',
                                top: 0,
                                zIndex: 1,
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: 12,
                                padding: '20px 22px 12px',
                                background: 'linear-gradient(180deg, #fcfcfd 0%, #ffffff 100%)',
                                borderBottom: '1px solid rgba(15, 31, 50, 0.08)',
                            }}
                        >
                            <div>
                                <h2
                                    id="add-facility-title"
                                    style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
                                >
                                    Add facility
                                </h2>
                                <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45, maxWidth: 520 }}>
                                    Register a new care site for your network: where it&apos;s located, how to reach the front office, and a
                                    main contact. You can open the workspace as soon as you&apos;re done.
                                </p>
                            </div>
                            <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setAddFacilityOpen(false)}
                                aria-label="Close"
                            >
                                <span className="material-icons-round" style={{ fontSize: 20 }}>close</span>
                            </button>
                        </div>
                        <div style={{ padding: '16px 22px 22px' }}>
                            <p
                                className="label"
                                style={{ marginBottom: 8, fontSize: 10, color: 'var(--text-disabled)' }}
                            >
                                Organization
                            </p>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label className="label" htmlFor="cf-name">name</label>
                                    <input
                                        id="cf-name"
                                        className="input"
                                        value={createForm.name}
                                        onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="label" htmlFor="cf-facility-email">Facility_email</label>
                                    <input
                                        id="cf-facility-email"
                                        className="input"
                                        type="email"
                                        value={createForm.email}
                                        onChange={e => setCreateForm(f => ({ ...f, email: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label className="label" htmlFor="cf-admin-email">admin_email</label>
                                    <input
                                        id="cf-admin-email"
                                        className="input"
                                        type="email"
                                        value={createForm.admin_email}
                                        onChange={e => setCreateForm(f => ({ ...f, admin_email: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <span className="label">region</span>
                                    <CustomSelect
                                        value={createForm.region}
                                        onChange={v => setCreateForm(f => ({ ...f, region: v }))}
                                        options={GHANA_REGION_OPTIONS}
                                        placeholder="Select region"
                                    />
                                </div>
                                <div>
                                    <label className="label" htmlFor="cf-city">city</label>
                                    <input
                                        id="cf-city"
                                        className="input"
                                        value={createForm.city}
                                        onChange={e => setCreateForm(f => ({ ...f, city: e.target.value }))}
                                    />
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label className="label" htmlFor="cf-address">address</label>
                                    <input
                                        id="cf-address"
                                        className="input"
                                        value={createForm.address}
                                        onChange={e => setCreateForm(f => ({ ...f, address: e.target.value }))}
                                    />
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label className="label" htmlFor="cf-contact-local">contact_phone</label>
                                    <p style={{ margin: '0 0 6px', fontSize: 11, color: 'var(--text-muted)' }}>
                                        Country and local number; saved as E.164 (e.g. +233…)
                                    </p>
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
                                        <div style={{ minWidth: 170, flex: '0 1 200px' }}>
                                            <CustomSelect
                                                value={contactPhoneCountry}
                                                onChange={v => {
                                                    setContactPhoneCountry(v);
                                                    setContactPhoneLocal(l => l.slice(0, getPhoneCountryByCode(v).digits));
                                                }}
                                                options={countryOptions}
                                                placeholder="Country"
                                            />
                                        </div>
                                        <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                                            <input
                                                id="cf-contact-local"
                                                className="input"
                                                value={contactPhoneLocal}
                                                onChange={e =>
                                                    setContactPhoneLocal(
                                                        e.target.value.replace(/\D/g, '').slice(0, contactPhoneMeta.digits)
                                                    )
                                                }
                                                placeholder={`${contactPhoneMeta.digits} digits`}
                                                maxLength={contactPhoneMeta.digits}
                                                inputMode="numeric"
                                                autoComplete="tel-national"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <span className="label">subscription_type</span>
                                    <div>
                                        <CustomSelect
                                            value={createForm.subscription_type}
                                            onChange={v =>
                                                setCreateForm(f => ({
                                                    ...f,
                                                    subscription_type: v as SubscriptionTypeValue,
                                                }))
                                            }
                                            options={SUBSCRIPTION_SELECT_OPTIONS}
                                            placeholder="Select term"
                                        />
                                    </div>
                                </div>
                            </div>
                            <p
                                className="label"
                                style={{ margin: '8px 0 8px', fontSize: 10, color: 'var(--text-disabled)' }}
                            >
                                primary_contact_*
                            </p>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                                <div>
                                    <label className="label" htmlFor="cf-pfn">primary_contact_first_name</label>
                                    <input
                                        id="cf-pfn"
                                        className="input"
                                        value={createForm.primary_contact_first_name}
                                        onChange={e => setCreateForm(f => ({ ...f, primary_contact_first_name: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label className="label" htmlFor="cf-pln">primary_contact_last_name</label>
                                    <input
                                        id="cf-pln"
                                        className="input"
                                        value={createForm.primary_contact_last_name}
                                        onChange={e => setCreateForm(f => ({ ...f, primary_contact_last_name: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label className="label" htmlFor="cf-pem">primary_contact_email</label>
                                    <input
                                        id="cf-pem"
                                        className="input"
                                        type="email"
                                        value={createForm.primary_contact_email}
                                        onChange={e => setCreateForm(f => ({ ...f, primary_contact_email: e.target.value }))}
                                    />
                                </div>
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label className="label" htmlFor="cf-primary-local">primary_contact_phone</label>
                                    <p style={{ margin: '0 0 6px', fontSize: 11, color: 'var(--text-muted)' }}>
                                        Country and local number; saved as E.164
                                    </p>
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
                                        <div style={{ minWidth: 170, flex: '0 1 200px' }}>
                                            <CustomSelect
                                                value={primaryPhoneCountry}
                                                onChange={v => {
                                                    setPrimaryPhoneCountry(v);
                                                    setPrimaryPhoneLocal(l => l.slice(0, getPhoneCountryByCode(v).digits));
                                                }}
                                                options={countryOptions}
                                                placeholder="Country"
                                            />
                                        </div>
                                        <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                                            <input
                                                id="cf-primary-local"
                                                className="input"
                                                value={primaryPhoneLocal}
                                                onChange={e =>
                                                    setPrimaryPhoneLocal(
                                                        e.target.value.replace(/\D/g, '').slice(0, primaryPhoneMeta.digits)
                                                    )
                                                }
                                                placeholder={`${primaryPhoneMeta.digits} digits`}
                                                maxLength={primaryPhoneMeta.digits}
                                                inputMode="numeric"
                                                autoComplete="tel-national"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <label
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    cursor: 'pointer',
                                    fontSize: 13,
                                    color: 'var(--text-primary)',
                                    marginBottom: 16,
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={createForm.external_messaging_enabled}
                                    onChange={e => setCreateForm(f => ({ ...f, external_messaging_enabled: e.target.checked }))}
                                    style={{ accentColor: 'var(--helix-primary)' }}
                                />
                                <span>external_messaging_enabled</span>
                            </label>
                            {createError && (
                                <div
                                    style={{
                                        marginBottom: 12,
                                        padding: '10px 12px',
                                        borderRadius: 8,
                                        background: 'var(--critical-bg)',
                                        border: '1px solid rgba(140,90,94,0.2)',
                                        color: 'var(--critical)',
                                        fontSize: 13,
                                    }}
                                >
                                    {createError}
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => setAddFacilityOpen(false)}
                                    disabled={createSubmitting}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="btn btn-primary btn-sm"
                                    disabled={createSubmitting}
                                >
                                    {createSubmitting ? 'Creating…' : 'Create facility'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
                </div>
            )}
        </div>
    );
}
