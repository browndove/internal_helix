import type { ReactNode } from 'react';

export default function PlatformLayout({ children }: { children: ReactNode }) {
    return <div style={{ minHeight: '100vh' }}>{children}</div>;
}
