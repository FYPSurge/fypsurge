import { findCoins } from './coins.ts';
import { openDb } from './db.ts';
import { ensembleSource } from './ensemble.ts';
import { mockSource } from './mock.ts';
import { crossing, growth, posts, series, surge } from './score.ts';
import type { Clip, Coin, Feed, Point, Sample, Tier, TrendSource } from './types.ts';
import { NETWORK } from './network.ts';

// Polls the source, stores every reading, scores it and tells every open page.
// ponytail: one process holds live state and fan-out; add Redis pub/sub if it ever runs on more than one server.

const KEEP_MS = 12 * 3600_000 + 5 * 60_000, SHOW_MS = 48 * 3600_000, NEW_MS = 30 * 24 * 3600_000; // scores use 12 hours; a hashtag stays on screen for 2 days after its last check
type Live = { points: Point[]; firstSeen: number; clips: Clip[]; coins: Coin[] | null; coinsAt: number; score: number; tier: Tier; peak: Tier; enteredAt: number };

/** Real TikTok data as soon as there is a key, the demo until then. */
function pickSource(): TrendSource {
  const token = process.env.ENSEMBLE_TOKEN?.trim();
  return token ? ensembleSource(token, Number(process.env.ENSEMBLE_UNITS) || 50) : mockSource();
}

async function start() {
  const source = pickSource(), db = await openDb(source.demo);
  const live = new Map<string, Live>(), listeners = new Set<(f: string) => void>();
  // ponytail: in demo mode the database lives in memory, so devnet launch counts reset on restart; real data (and mainnet, which needs it) is kept.
  let payload = '', polls = 0, launched = await db.launches(NETWORK);

  const get = (tag: string, firstSeen: number) => {
    let t = live.get(tag);
    if (!t) live.set(tag, t = { points: [], firstSeen, clips: [], coins: null, coinsAt: 0, score: 0, tier: 0, peak: 0, enteredAt: 0 });
    return t;
  };
  const take = (s: Sample) => {
    const t = get(s.tag, s.born ?? s.at);
    t.firstSeen = Math.min(t.firstSeen, s.born ?? s.at);
    t.points.push({ at: s.at, videos: s.videos, creators: s.creators, views: s.views });
    while (t.points[0].at < s.at - KEEP_MS) t.points.shift();
    t.clips = s.clips; if (s.coins) t.coins = s.coins;
  };
  const rescore = (first = false) => {
    for (const t of live.values()) {
      Object.assign(t, surge(t.points, (t.points[t.points.length - 1].at - t.firstSeen) / 60_000));
      const { peak, entered } = crossing(t.peak, t);
      t.peak = peak;
      if (entered && !first) t.enteredAt = Date.now(); // moving up a tier puts it at the top of the feed
    }
  };
  const publish = () => {
    // Hashtags that are taking off first, newest crossing on top. With real data the new ones still being watched follow, best score first.
    const top = new Set<string>(); // hashtags from the same top video are one story: only the best placed one is shown
    const trends = [...live].filter(([, t]) => source.demo ? t.enteredAt : t.tier || t.firstSeen > Date.now() - NEW_MS)
      .sort(([, a], [, b]) => source.demo ? b.enteredAt - a.enteredAt : +!!b.tier - +!!a.tier || (a.tier ? b.enteredAt - a.enteredAt : b.score - a.score))
      .filter(([, t]) => { const id = t.clips[0]?.id; return !id || !top.has(id) && top.add(id); }).slice(0, 50).map(([tag, t]) => {
      const last = t.points[t.points.length - 1];
      return {
        tag, score: t.score, tier: t.tier, growth: growth(t.points), perHour: Math.round(posts(t.points, 60)), videos: last.videos, creators: last.creators, views: last.views ?? 0,
        ageMin: Math.round((last.at - t.firstSeen) / 60_000), readAt: last.at, enteredAt: t.enteredAt || t.points[0].at, series: series(t.points), clips: t.clips, coins: t.coins,
      };
    });
    payload = JSON.stringify({ demo: source.demo, now: Date.now(), trends, online: listeners.size, launched, network: NETWORK, restUntil: source.restUntil ?? 0 } satisfies Feed);
    for (const send of listeners) send(payload);
  };

  for (const r of await db.recent()) Object.assign(get(r.tag, r.firstSeen), { points: r.points.filter(p => p.at >= r.points[r.points.length - 1].at - KEEP_MS), clips: r.clips });
  const past = await source.history?.() ?? [];
  await db.save(past); past.forEach(take);
  if (live.size) {
    rescore(true);
    // Whatever is already hot opens the feed, hottest on top.
    [...live.values()].filter(t => t.tier).sort((a, b) => b.score - a.score).forEach((t, i) => t.enteredAt = Date.now() - 4000 - i * 31_000);
  }
  publish();

  const from = process.env.LAUNCH_AT ? Date.parse(process.env.LAUNCH_AT) : 0;
  if (Number.isNaN(from)) throw new Error('LAUNCH_AT must look like 2026-12-20T22:15Z.');
  const tick = async () => {
    if (!source.demo && Date.now() < from || source.onlyWhenOpen && !listeners.size) return void setTimeout(tick, 2000);
    try {
      const samples = await source.poll([...live].map(([tag, t]) => ({ tag, at: t.points[t.points.length - 1].at, score: t.score })));
      const now = Math.max(Date.now(), ...samples.map(s => s.at)); // demo time runs ahead of ours
      samples.forEach(take);
      for (const [tag, t] of live) if (t.points[t.points.length - 1].at < now - SHOW_MS) live.delete(tag); // not checked for 2 days
      rescore(); publish();
      await db.save(samples);
      if (++polls % 300 === 0) await db.prune(now - 48 * 3600_000);
    } catch (e) { console.error('Trend poll failed, will retry:', source.demo ? e : (e as Error).message); publish(); } // keep the last good feed on screen
    setTimeout(tick, source.everyMs);
  };
  setTimeout(tick, source.everyMs);

  // Is there a coin already? Asked again every 5 minutes for everything on the feed, oldest answer first.
  const checkCoins = async () => {
    const shown = [...live].filter(([, t]) => t.coinsAt < Date.now() - 5 * 60_000).sort(([, a], [, b]) => a.coinsAt - b.coinsAt).slice(0, 20);
    for (const [tag, t] of shown) {
      t.coinsAt = Date.now();
      try { t.coins = await findCoins(tag); } catch (e) { console.error('Coin check failed, will retry:', (e as Error).message); }
    }
    if (shown.length) publish();
    setTimeout(checkCoins, 5000);
  };
  if (!source.demo) checkCoins();

  return {
    latest: () => payload,
    listen(fn: (f: string) => void) { listeners.add(fn); publish(); return () => { listeners.delete(fn); publish(); }; }, // everyone sees the new head count
    async launch(signature: string, mint: string) { if (await db.addLaunch(signature, mint, NETWORK)) { launched++; publish(); } },
  };
}

// On globalThis so dev reloads and separate route bundles share one engine.
const g = globalThis as typeof globalThis & { __engine?: ReturnType<typeof start> };
export const engine = () => g.__engine ??= start().catch(e => { g.__engine = undefined; throw e; });
