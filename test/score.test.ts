import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossing, growth, posts, series, surge } from '../src/lib/score.ts';
import { mockSource } from '../src/lib/mock.ts';
import type { Point, Tier } from '../src/lib/types.ts';

const MIN = 60_000;
/** Readings every 5 minutes for 12 hours; `rate` gives posts per minute, `ago` minutes back. */
const build = (rate: (ago: number) => number, older = 0, breadth = 0.9) => {
  let videos = older; const out: Point[] = [];
  for (let ago = 720; ago >= 0; ago -= 5) { videos += rate(ago) * 5; out.push({ at: 1e12 - ago * MIN, videos, creators: videos * breadth }); }
  return out;
};
const rising = (perHour: number) => (ago: number) => 50 * 2 ** (-ago * perHour / 60);

test('posts and growth read the right windows', () => {
  const p = build(ago => ago < 60 ? 20 : 10);
  assert.equal(posts(p, 60), 1200);
  assert.equal(posts(p, 60, 60), 600);
  assert.equal(growth(p), 100);
  const s = series(p); assert.equal(s.length, 36); assert.equal(s[35], 200); assert.equal(s[0], 100);
});
test('faster growth scores higher', () => {
  const [flat, slow, fast] = [0, 1, 4].map(g => surge(build(rising(g)), 180).score);
  assert.ok(flat < slow && slow < fast, `${flat} ${slow} ${fast}`);
  assert.ok(flat < 60, 'a steady hashtag must not enter the feed');
  assert.ok(fast >= 80, 'a fast young hashtag must be at least Surging');
});
test('old, saturated or single-creator trends are held back', () => {
  const base = surge(build(rising(3)), 180).score;
  assert.ok(surge(build(rising(3)), 7200).score < base);
  assert.ok(surge(build(rising(3), 400_000), 180).score < base);
  assert.ok(surge(build(rising(3), 0, 0.05), 180).score < base);
});
test('thin or falling data never breaks the score', () => {
  assert.deepEqual(surge([], 0), { score: 0, tier: 0 });
  assert.equal(surge(build(() => 0), 60).tier, 0);
  const p = build(ago => ago < 60 ? 1 : 50); assert.ok(surge(p, 60).tier === 0 && growth(p) < 0);
});
test('hovering on a tier line counts once', () => {
  let peak: Tier = 0, n = 0;
  for (const score of [58, 61, 59, 60, 58, 62, 50, 61]) { const r = crossing(peak, { score, tier: score >= 60 ? 1 : 0 }); peak = r.peak; if (r.entered) n++; }
  assert.equal(n, 2); // once at 61, and again only after a real drop to 50
});
test('the demo keeps moving: steady arrivals, and Exploding stays rare', async () => {
  const src = mockSource(), pts = new Map<string, Point[]>(), peaks = new Map<string, Tier>();
  const run = (samples: Awaited<ReturnType<typeof src.poll>>) => samples.forEach(s => { const p = pts.get(s.tag) ?? []; p.push(s); pts.set(s.tag, p); });
  run(await src.history!()); let ups = 0, boom = 0; const n = 600;
  for (let i = 0; i < n; i++) {
    run(await src.poll([]));
    for (const [tag, p] of pts) { const now = surge(p.slice(-900), (p.at(-1)!.at - p[0].at) / MIN), r = crossing(peaks.get(tag) ?? 0, now); if (r.entered) ups++; if (now.tier === 3) boom++; peaks.set(tag, r.peak); }
  }
  console.log(`arrivals per minute of watching: ${(ups / (n * 2 / 60)).toFixed(1)}, average Exploding at once: ${(boom / n).toFixed(2)}`);
  assert.ok(ups > n / 20, `only ${ups} arrivals`); assert.ok(boom / n < 3, `too many exploding: ${boom / n}`);
});
