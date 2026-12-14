import { engine } from '../../../../lib/engine.ts';
import { checkSigned, ipOf, limited, NETWORK, sendVamp } from '../../../../lib/vamp.ts';

export const dynamic = 'force-dynamic';
export const maxDuration = 120; // confirmation can take a minute
const no = (status: number, error: string) => Response.json({ error }, { status });

/** Sends a launch the user's wallet and the coin's key have already signed. The server adds nothing and signs nothing. */
export async function POST(req: Request) {
  if (limited(`send:${ipOf(req)}`, 5)) return no(429, 'Too many launches from here. Wait a minute.');
  if (NETWORK === 'mainnet' && !process.env.ENSEMBLE_TOKEN?.trim()) return no(503, 'Launching on mainnet is off while the feed shows demo data.');
  const body = await req.json().catch(() => null), height = Number(body?.lastValidBlockHeight);
  if (!Number.isSafeInteger(height) || height <= 0) return no(400, 'That is not a signed launch.');
  const c = checkSigned(body?.tx);
  if (!c.ok) return no(400, c.error);
  try {
    const r = await sendVamp(c.tx, c.mint, height);
    if (r.ok) await engine().then(e => e.launch(r.signature, r.mint)).catch(e => console.error('Could not count the launch:', (e as Error).message)); // the coin exists either way
    return Response.json(r, { status: r.ok ? 200 : 422 });
  } catch (e) {
    console.error('Vamp send failed:', (e as Error).message);
    return no(502, 'Could not reach the network. Nothing was confirmed; check your wallet before trying again.');
  }
}
