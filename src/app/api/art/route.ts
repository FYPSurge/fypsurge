import { ipOf, limited, sniff } from '../../../lib/vamp.ts';

export const dynamic = 'force-dynamic';
const no = (status: number, error: string) => Response.json({ error }, { status });

/** AI coin art from a text prompt, through Pollinations (free; their logo is stamped on unless POLLINATIONS_TOKEN is set).
 *  Goes through here so the browser gets a same-origin image it can draw and upload, and so it can be rate-limited. */
export async function GET(req: Request) {
  if (limited(`art:${ipOf(req)}`, 8)) return no(429, 'Too many images from here. Wait a minute.');
  const q = new URL(req.url).searchParams, prompt = (q.get('prompt') ?? '').trim(), seed = Number(q.get('seed'));
  if (!prompt || prompt.length > 300 || /[\u0000-\u001f]/.test(prompt)) return no(400, 'Describe the image in 1 to 300 characters.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 1e9) return no(400, 'Bad seed.');
  const token = process.env.POLLINATIONS_TOKEN?.trim();
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=512&height=512&seed=${seed}&nologo=${token ? 'true' : 'false'}&safe=true`;
  try {
    const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(60_000) });
    // ponytail: the free tier is one image per 45 s per IP, and every visitor shares this server's IP. Set POLLINATIONS_TOKEN before launch.
    if (r.status === 402 || r.status === 429) {
      const wait = Number(r.headers.get('retry-after')) || Number((await r.text()).match(/retry after (\d+)/i)?.[1]) || 45;
      return no(429, `Free AI images are one every 45 seconds for the whole site. Try again in ${wait} s, or upload an image.`);
    }
    const bytes = new Uint8Array(await r.arrayBuffer()), type = sniff(bytes);
    if (!r.ok || !type || bytes.length > 4 * 1024 * 1024) throw new Error(`status ${r.status}, ${bytes.length} bytes`);
    return new Response(bytes, { headers: { 'Content-Type': type, 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('AI image failed:', (e as Error).message);
    return no(502, 'The image service did not answer. Try again in a moment.');
  }
}
