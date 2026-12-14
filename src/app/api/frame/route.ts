import { engine } from '../../../lib/engine.ts';
import type { Feed } from '../../../lib/types.ts';
import { ipOf, limited, sniff } from '../../../lib/vamp.ts';

export const dynamic = 'force-dynamic';
const no = (status: number, error: string) => Response.json({ error }, { status });

/** The cover frame of one of a hashtag's top videos, for the coin image.
 *  Only covers already in the live feed can be fetched, picked by hashtag and position, never a URL from the browser. */
export async function GET(req: Request) {
  if (limited(`frame:${ipOf(req)}`, 20)) return no(429, 'Too many frames from here. Wait a minute.');
  const q = new URL(req.url).searchParams, tag = q.get('tag') ?? '', i = Number(q.get('i') ?? 0);
  if (!Number.isInteger(i) || i < 0 || i > 50) return no(400, 'Bad frame number.');
  const feed: Feed = JSON.parse((await engine()).latest());
  const clips = feed.trends.find(t => t.tag === tag)?.clips.filter(c => c.poster?.startsWith('https://')) ?? [];
  if (!clips.length) return no(404, 'This hashtag has no video frames right now.');
  const clip = clips[i % clips.length]; // the feed lists the most fitting first: fastest-growing in real data, most viewed in the demo
  try {
    const r = await fetch(clip.poster, { signal: AbortSignal.timeout(15_000) });
    const bytes = new Uint8Array(await r.arrayBuffer()), type = sniff(bytes);
    if (!r.ok || !type || bytes.length > 4 * 1024 * 1024) throw new Error(`status ${r.status}, ${bytes.length} bytes`);
    return new Response(bytes, { headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Clip-By': clip.by, 'X-Clip-Count': String(clips.length) } });
  } catch (e) {
    console.error('Video frame failed:', (e as Error).message);
    return no(502, 'Could not get that video frame. Try again.');
  }
}
