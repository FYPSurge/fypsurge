import { buildVamp, ipOf, limited, MAX_BODY, metadataUri, NETWORK, parseVamp, readCapped } from '../../../lib/vamp.ts';

export const dynamic = 'force-dynamic';
const no = (status: number, error: string) => Response.json({ error }, { status });

/** Returns an unsigned launch transaction and its exact cost. Signing happens in the user's wallet, sending in /api/vamp/send. */
export async function POST(req: Request) {
  if (limited(ipOf(req), 5)) return no(429, 'Too many launches from here. Wait a minute.');
  if (NETWORK === 'mainnet' && !process.env.ENSEMBLE_TOKEN?.trim()) return no(503, 'Launching on mainnet is off while the feed shows demo data.');
  if (!req.headers.get('content-type')?.startsWith('multipart/form-data')) return no(415, 'Send the launch as a form.');
  const form = await readCapped(req, MAX_BODY).catch(() => null);
  if (!form) return no(413, 'The launch is too big. Keep the image under 4 MB.');
  const p = await parseVamp(form);
  if (!p.ok) return no(400, p.error);
  try {
    const r = await buildVamp(p.v, await metadataUri(p.v));
    return r.ok ? Response.json(r) : Response.json({ error: r.error, logs: r.logs }, { status: 422 });
  } catch (e) {
    console.error('Vamp build failed:', (e as Error).message);
    return no(502, 'Could not reach the network to prepare the launch. Try again.');
  }
}
