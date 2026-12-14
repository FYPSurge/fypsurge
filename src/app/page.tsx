import { Landing } from '../components/Landing.tsx';
import { engine } from '../lib/engine.ts';

export const dynamic = 'force-dynamic';
export default async function Page() { return <Landing initial={JSON.parse((await engine()).latest())} />; }
