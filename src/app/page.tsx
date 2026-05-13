import { redirect } from 'next/navigation';

/**
 * In production, `src/proxy.ts` and `vercel.json` send every path to admin login.
 * In development, proxy skips that redirect; `/` stays on the local app via `/login`.
 */
export default function RootPage() {
  redirect('/login');
}
