import type { Metadata } from 'next';
import { FeedPage } from '../../components/FeedPage.tsx';
import { engine } from '../../lib/engine.ts';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Live feed | FYPSurge' };
export default async function Page() { return <FeedPage initial={JSON.parse((await engine()).latest())} />; }
