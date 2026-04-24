'use client';

import TopBar from '@/components/TopBar';
import FacilityAnalytics from '@/components/analytics/FacilityAnalytics';

export default function UsagePage() {
    return (
        <div className="app-main">
            <TopBar title="Usage" subtitle="Messaging & communication analytics" />
            <main
                style={{
                    flex: 1,
                    overflow: 'auto',
                    padding: '12px 28px 24px',
                    background: 'var(--bg-900)',
                }}
            >
                <FacilityAnalytics />
            </main>
        </div>
    );
}
