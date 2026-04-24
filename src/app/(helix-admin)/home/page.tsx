import { redirect } from 'next/navigation';

/**
 * "Home" is the operational overview (greeting, KPIs, needs attention, quick actions),
 * i.e. the same experience as /platform. Facility admin screens live under /facility/[id].
 */
export default function HomePage() {
    redirect('/platform');
}
