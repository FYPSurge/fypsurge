import type { Point, Tier } from './types.ts';

/** Everything that shapes the Surge Score. Tune here, then run `npm test`. */
export const SCORE = {
  windows: [[15, 0.45], [60, 0.35], [360, 0.2]] as const, // minutes, share of velocity
  weights: { velocity: 0.58, accel: 0.14, fresh: 0.14, breadth: 0.14 },
  steepness: 1.15, // how fast doubling time turns into points
  lift: 1.04,
  saturatedAt: 400_000, // videos; by here a trend has lost `saturationPenalty` of its score
  saturationPenalty: 0.35,
  tiers: [60, 80, 95] as const, // Heating, Surging, Exploding
  settle: 8, // points a trend must fall below its tier before crossing that line counts again
};

const MIN = 60_000;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Total videos at time t, filling gaps between readings with a straight line. Before the first reading it keeps the earliest pace we know, never 0 posts, which would make anything look like it is exploding. */
function videosAt(p: Point[], t: number) {
  if (t <= p[0].at) return p.length < 2 ? p[0].videos : Math.max(0, p[0].videos - (p[1].videos - p[0].videos) * (p[0].at - t) / (p[1].at - p[0].at));
  if (t >= p[p.length - 1].at) return p[p.length - 1].videos;
  let lo = 0, hi = p.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].at <= t) lo = m; else hi = m; }
  return p[lo].videos + (p[hi].videos - p[lo].videos) * (t - p[lo].at) / (p[hi].at - p[lo].at);
}

/** New posts in the `mins` minutes that ended `ago` minutes before the last reading. */
export function posts(p: Point[], mins: number, ago = 0) {
  const end = p[p.length - 1].at - ago * MIN;
  return Math.max(0, videosAt(p, end) - videosAt(p, end - mins * MIN));
}

export function growth(p: Point[], mins = 60) {
  const before = posts(p, mins, mins);
  return (posts(p, mins) - before) / Math.max(before, 2) * 100;
}

export function series(p: Point[], mins = 360, n = 36) {
  const w = mins / n;
  return Array.from({ length: n }, (_, i) => Math.round(posts(p, w, (n - 1 - i) * w)));
}

export function surge(p: Point[], ageMin: number): { score: number; tier: Tier } {
  if (p.length < 2) return { score: 0, tier: 0 };
  const perHour = (w: number) => Math.log2((posts(p, w) + 2) / (posts(p, w, w) + 2)) * 60 / w; // doublings an hour
  const curve = (x: number) => 1 - 2 ** (-SCORE.steepness * Math.max(0, x));
  const last = p[p.length - 1], w = SCORE.weights;

  const velocity = SCORE.windows.reduce((sum, [m, share]) => sum + share * curve(perHour(m) * (m > 60 ? 3 : 1)), 0);
  const accel = clamp(0.75 + (perHour(15) - perHour(60)) / 4);
  const fresh = 2 ** (-ageMin / 1440);
  const breadth = last.videos > 0 ? clamp(last.creators / last.videos) : 0;
  const saturation = 1 - SCORE.saturationPenalty * clamp(last.videos / SCORE.saturatedAt);

  const raw = w.velocity * velocity + w.accel * accel + w.fresh * fresh + w.breadth * breadth;
  const score = Math.round(100 * clamp(raw * SCORE.lift * saturation));
  return { score, tier: SCORE.tiers.filter(min => score >= min).length as Tier };
}

/** Has this trend newly crossed into a higher tier? Hovering around a line only counts once. */
export function crossing(peak: Tier, now: { score: number; tier: Tier }): { peak: Tier; entered: boolean } {
  if (now.tier > peak) return { peak: now.tier, entered: true };
  if (peak > 0 && now.score < SCORE.tiers[peak - 1] - SCORE.settle) return { peak: now.tier, entered: false };
  return { peak, entered: false };
}
