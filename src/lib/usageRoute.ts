/**
 * True when the admin shell is on the Usage / analytics page (path only, no query).
 */
export function isHelixUsagePath(pathname: string | null | undefined): boolean {
    if (!pathname) return false;
    const p = pathname.split('?')[0].replace(/\/$/, '') || '/';
    return p === '/usage';
}
