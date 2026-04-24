'use client';

import clsx from 'clsx';
import { usePathname } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import navSections from '@/components/navSections';
import { isHelixUsagePath } from '@/lib/usageRoute';

/**
 * Single shell for logged-in admin routes so Sidebar does not remount on every
 * client navigation (avoids facility name flashing back to the fallback).
 */
export default function HelixAdminLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const usageFocus = isHelixUsagePath(pathname);
    return (
        <div className={clsx('app-shell', usageFocus && 'app-shell--usage-focus')}>
            <Sidebar sections={navSections} usageFocus={usageFocus} />
            {children}
        </div>
    );
}
