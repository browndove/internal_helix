/**
 * Appends date range query params for usage/analytics API calls.
 * Adjust param names to match your backend if different.
 */
export function appendUsageMetricsRange(
    params: URLSearchParams,
    from: string,
    to: string,
): void {
    if (from) params.set('from', from);
    if (to) params.set('to', to);
}
