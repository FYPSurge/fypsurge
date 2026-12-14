import type { Clip, Sample, TrendSource, Watch } from './types.ts';

/**
 * Real TikTok data from EnsembleData (https://ensembledata.com/apis/docs). Every poll spends about one unit on one of two things:
 *  - a search (20 posts of the last day, newest or most liked), to collect new hashtags worth a look
 *  - one hashtag: its real video total, plus up to 200 posts with the exact time each went up
 */
const SEARCHES = ['meme', 'brainrot', 'new trend', 'funny animal', 'cat', 'weird', 'caught on camera', 'dog', 'ai video', 'challenge', 'lore', 'capybara', 'side eye', 'npc', 'raccoon', 'what is this'];
// Tags people add to everything. They never surge, and looking each one up costs a unit.
const COMMON = /fyp|foryou|fory|viral|^trend|newtrend|tiktok|xyz|explore|capcut|follow|blowthisup|parati|duet|stitch|^(fy|meme|memes|funny|fun|funnyvideos?|comedy|humou?r|lol|cats?|dogs?|animals?|pets?|love|music|dance|art|food|gaming|gamer?|anime|news|pov|edit|ai|aivideo|usa|uk|life|relatable|challenge|brainrot|storytime|school|family|couple|song|video|weird|cute|lore|npc)$/;
// Real people's worst days are not coins.
const GRIM = /missing|prayfor|^rip|restinpeace|suicide|shooting|murder|killed|funeral|cancer|nsfw|onlyfans|sextape/;
const PROBLEM: Record<number, string> = {
  491: 'EnsembleData does not know this key. Check ENSEMBLE_TOKEN in .env.local.', 492: 'Confirm your email address with EnsembleData first.',
  493: 'The EnsembleData plan or trial has ended.', 495: 'All EnsembleData units for today are used. Polling continues after midnight UTC.',
};
const PEOPLE = 2, PROMISING = 40; // hashtags used by this many different people are looked up first; below this score a hashtag is re-checked only once
const HOUR = 3600_000, NEW_FOR = 30 * 24 * HOUR, STEP = 5 * 60_000, PAGE_POSTS = 180; // cursors 0 to 180 are ten pages, which is what one unit buys

export const usable = (tag: string) => /^[a-z0-9_]{2,30}$/.test(tag) && !/^\d{3,}$/.test(tag) && !COMMON.test(tag) && !GRIM.test(tag);

/** When a hashtag was first used (ms), read from its TikTok id at no cost. Long ids hold the second in their top bits; short ones are from TikTok's early years (0). */
export function created(id: unknown) {
  const s = String(id ?? ''); if (!/^[1-9]\d*$/.test(s)) return undefined;
  return s.length >= 18 ? Number(BigInt(s) >> 32n) * 1000 : s.length >= 15 ? Number(BigInt(s) >> 20n) * 1000 : 0;
}

type Found = { speed: number; by: Set<string> };
/** New hashtags in search results, each with who posted it and the views per hour of its fastest post. Old ones are skipped: a lookup costs a unit and they hardly ever surge. */
export function candidates(results: any[], now: number) {
  const out = new Map<string, Found>();
  for (const { aweme_info: p } of results ?? []) {
    if (!p?.create_time) continue;
    const speed = (p.statistics?.play_count ?? 0) / Math.max(1, (now - p.create_time * 1000) / HOUR);
    for (const x of p.text_extra ?? []) {
      const tag = String(x.hashtag_name ?? '').toLowerCase();
      if (!usable(tag) || (created(x.hashtag_id) ?? now) < now - NEW_FOR) continue;
      const had = out.get(tag);
      out.set(tag, { speed: Math.max(had?.speed ?? 0, speed), by: (had?.by ?? new Set()).add(String(p.author?.uid ?? '')) });
    }
  }
  return out;
}

/** One hashtag lookup as readings. `since` is the last reading we already have. */
export function readings(tag: string, d: any, now: number, since = 0): Sample[] {
  const total = Number(d?.video_count) || 0; if (!total) return [];
  const posts = (d.posts ?? []).map((p: any) => ({
    id: String(p.itemInfos?.id ?? ''), at: Number(p.itemInfos?.createTime) * 1000, by: String(p.authorInfos?.uniqueId ?? ''), cover: String(p.itemInfos?.covers?.[0] ?? ''), moving: String(p.itemInfos?.coversDynamic?.[0] ?? ''),
    views: Number(p.itemInfos?.playCount) || 0, likes: Number(p.itemInfos?.diggCount) || 0, shares: Number(p.itemInfos?.shareCount) || 0, comments: Number(p.itemInfos?.commentCount) || 0,
  })).filter((p: { at: number }) => p.at > 0 && p.at <= now + HOUR);
  const n = posts.length, sum = (k: 'likes' | 'shares' | 'comments') => posts.reduce((s: number, p: any) => s + p[k], 0);
  const speed = (p: { views: number; at: number }) => p.views / Math.max(1, (now - p.at) / HOUR);
  const clips: Clip[] = posts.filter((p: any) => /^\d+$/.test(p.id) && /^[\w.]+$/.test(p.by) && p.cover.startsWith('https://')).sort((a: any, b: any) => speed(b) - speed(a)).slice(0, 3)
    .map((p: any) => ({ id: p.id, poster: p.cover, ...(p.moving.startsWith('https://') && { moving: p.moving }), focus: 50, by: p.by, views: p.views }));
  const born = n ? Math.min(...posts.map((p: any) => p.at)) : now, breadth = n ? new Set(posts.map((p: any) => p.by)).size / n : 0;
  const read = (at: number, videos: number): Sample => ({
    tag, at, born, videos, creators: Math.round(videos * breadth), views: Number(d.view_count) || 0, // likes, shares and comments cover only the posts we were shown
    likes: sum('likes'), shares: sum('shares'), comments: sum('comments'), clips,
  });
  const out: Sample[] = [];
  // While a hashtag is small we are shown most of its posts, so their times give its real curve from a single lookup.
  if (n / total >= 0.5) for (let at = Math.max(since + STEP, now - 12 * HOUR, born - STEP); at < now - STEP / 2; at += STEP) {
    const after = posts.filter((p: any) => p.at > at).length;
    out.push(read(at, Math.max(0, total - Math.round(after * total / n))));
  }
  // A big hashtag only gives its total, and the posts we are shown are its most popular from any time, not its newest.
  // So the first lookup also leaves a reading 6 hours back at its lifetime average pace, and the next lookup is measured against that, not against nothing.
  // ponytail: the oldest popular post stands in for its birth; a hashtag older than that looks a little faster than it is.
  else if (!since) out.push(read(now - 6 * HOUR, Math.max(0, Math.round(total - total * 6 * HOUR / Math.max(24 * HOUR, now - born)))));
  out.push(read(now, total));
  return out;
}

export function ensembleSource(token: string, unitsPerDay = 50): TrendSource {
  const queue = new Map<string, Found>(), seen = new Map<string, number>(), rechecked = new Set<string>();
  const slots = Math.max(3, Math.round(unitsPerDay / 4 / 96)); // how many hashtags a quarter of the units can re-check every 15 minutes
  const small = unitsPerDay <= 200; // the free plan: about two lively hours a day beat one lookup every half hour
  let turn = 0, searched = 0;

  async function call(path: string, params: Record<string, string>) {
    const r = await fetch(`https://ensembledata.com/apis${path}?${new URLSearchParams({ ...params, token })}`, { signal: AbortSignal.timeout(90_000), cache: 'no-store' });
    if (!r.ok) throw new Error(PROBLEM[r.status] ?? `EnsembleData answered ${r.status}.`); // never the address: it has the key in it
    return (await r.json()).data;
  }
  async function search() {
    const n = searched++, name = SEARCHES[n % SEARCHES.length], round = Math.floor(n / SEARCHES.length);
    const sorting = (n + round) % 2 ? '1' : '2'; // 2 is newest, 1 is most liked; each word gets the other one next round
    const found = await call('/tt/keyword/search', { name, period: '1', sorting });
    for (const [tag, f] of candidates(found?.data, Date.now())) {
      const had = queue.get(tag);
      queue.set(tag, { speed: Math.max(had?.speed ?? 0, f.speed), by: new Set([...had?.by ?? [], ...f.by]) });
    }
    return [];
  }
  async function look(tag: string, since?: number) {
    queue.delete(tag); seen.set(tag, Date.now());
    return readings(tag, await call('/tt/hashtag/recent-posts', { name: tag, days: '10000', max_cursor: String(PAGE_POSTS) }), Date.now(), since);
  }
  /** A small plan spends a unit every 2.5 minutes until they are gone; others spread them over the rest of the day. Asking what is left is free. */
  async function pace() {
    const now = Date.now(), midnight = Math.ceil(now / 864e5) * 864e5;
    const used = await call('/customer/get-used-units', { date: new Date(now).toISOString().slice(0, 10) });
    const left = unitsPerDay - Object.values(used ?? {}).reduce<number>((s, n) => s + (Number(n) || 0), 0);
    source.restUntil = left <= 0 ? midnight + 60_000 : 0;
    return left <= 0 ? midnight - now + 60_000 : turn < 8 && left > unitsPerDay / 2 ? 3000 : small ? 150_000 : Math.max(3000, (midnight - now) / left);
  }

  const source: TrendSource = {
    demo: false,
    onlyWhenOpen: small,
    everyMs: 1000,
    async poll(watching: Watch[]) {
      const now = Date.now(), known = new Map(watching.map(w => [w.tag, w.at]));
      for (const [tag, at] of seen) if (at < now - 12 * HOUR) seen.delete(tag);
      for (const tag of queue.keys()) if (seen.has(tag) || known.has(tag)) queue.delete(tag);
      const due = watching.filter(w => w.at < now - 10 * 60_000 && (w.score >= PROMISING || !rechecked.has(w.tag))).sort((a, b) => b.score - a.score).slice(0, slots).sort((a, b) => a.at - b.at)[0];
      const step = turn++ % 4; // one look in four may go to a hashtag only one person uses, so the page also gets brand new ones
      const next = [...queue].filter(([, f]) => step === 3 || f.by.size >= PEOPLE).sort(([, a], [, b]) => b.by.size - a.by.size || b.speed - a.speed)[0]?.[0];
      try {
        if (due && step === 2) { rechecked.add(due.tag); return await look(due.tag, due.at); }
        return step === 0 || !next ? await search() : await look(next);
      } finally { source.everyMs = await pace().catch(() => 10 * 60_000); }
    },
  };
  return source;
}
