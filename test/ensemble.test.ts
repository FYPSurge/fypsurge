import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCoins } from '../src/lib/coins.ts';
import { candidates, created, ensembleSource, readings, usable } from '../src/lib/ensemble.ts';
import { surge } from '../src/lib/score.ts';

// Response shapes follow the examples in https://ensembledata.com/apis/docs
const MIN = 60_000, NOW = 1_800_000_000_000;
const post = (ago: number, i: number) => ({
  itemInfos: { id: String(7e17 + i), createTime: String((NOW - ago * MIN) / 1000), playCount: 1000 + i, diggCount: 5, shareCount: 1, commentCount: 2, covers: ['https://p16.example/c.jpg'] },
  authorInfos: { uniqueId: `user${i}` },
});
/** A young hashtag whose posting rate doubles every 30 minutes. */
const young = () => { const posts = []; for (let ago = 240, i = 0; ago > 0; ago--) for (let k = 0; k < 5 * 2 ** (-ago / 30) + (ago % 9 ? 0 : 1); k++) posts.push(post(ago, i++)); return posts; };

test('one lookup of a small hashtag gives its real curve', () => {
  const posts = young(), r = readings('tinytrend', { video_count: posts.length, view_count: 9, posts }, NOW), last = r.at(-1)!;
  assert.equal(last.videos, posts.length); assert.equal(last.at, NOW); assert.equal(last.creators, posts.length);
  const mid = r.find(s => s.at >= NOW - 60 * MIN)!;
  assert.equal(mid.videos, posts.filter(p => +p.itemInfos.createTime * 1000 <= mid.at).length);
  assert.ok(r.every((s, i) => !i || (s.videos >= r[i - 1].videos && s.at > r[i - 1].at)), 'totals only go up, times in order');
  assert.ok(surge(r, 240).score >= 60, `a young doubling hashtag should reach the feed, got ${surge(r, 240).score}`);
  assert.equal(last.clips.length, 3); assert.equal(last.born, NOW - 240 * MIN);
  assert.ok(readings('tinytrend', { video_count: posts.length, posts }, NOW, NOW - 20 * MIN).every(s => s.at > NOW - 20 * MIN), 'never rewrites old readings');
});
test('a big hashtag is measured against its lifetime pace, not against nothing', () => {
  const DAY = 1440 * MIN, old = [post(100 * DAY / MIN, 1), post(30, 2)], total = 100_000; // 100 days old: 1,000 posts a day, about 7 every 10 minutes
  const first = readings('huge', { video_count: total, posts: old }, NOW);
  assert.deepEqual(first.map(s => [s.at, s.videos]), [[NOW - 6 * 60 * MIN, total - 250], [NOW, total]]);
  assert.deepEqual(readings('huge', { video_count: total, posts: old }, NOW + 10 * MIN, NOW).map(s => s.at), [NOW + 10 * MIN], 'only the first lookup adds a starting point');
  const next = (added: number) => surge([...first, { ...first[1], at: NOW + 10 * MIN, videos: total + added }], 100 * 1440).score;
  const steady = next(7), fast = next(140);
  assert.ok(steady < 40, `posting at its usual pace is not a surge, got ${steady}`);
  assert.ok(fast >= 60, `posting 20 times its usual pace reaches the feed, got ${fast}`);
  const later = surge([first[1], { ...first[1], at: NOW + 10 * MIN, videos: total + 7 }], 100 * 1440).score;
  assert.ok(later < 40, `two readings alone do not look like a surge, got ${later}`);
});
test('junk gives nothing', () => {
  assert.deepEqual(readings('gone', { video_count: 0, posts: [] }, NOW), []); assert.deepEqual(readings('gone', undefined, NOW), []);
  const bad = readings('x1', { video_count: 1, posts: [{ itemInfos: { id: '"><script>', createTime: NOW / 1000 - 60, covers: ['javascript:1'] }, authorInfos: { uniqueId: 'a/../b' } }] }, NOW);
  assert.deepEqual(bad.at(-1)!.clips, []);
});
test('search results become candidates, without the tags everyone uses', () => {
  const found = candidates([{ aweme_info: { create_time: NOW / 1000 - 7200, statistics: { play_count: 8000 }, text_extra: [{ hashtag_name: 'NightShiftFrog' }, { hashtag_name: 'fypシ' }, { hashtag_name: 'foryoupage' }, { hashtag_name: 'cat' }, {}] } }, {}], NOW);
  assert.deepEqual([...found], [['nightshiftfrog', { speed: 4000, by: new Set(['']) }]]);
  assert.ok(usable('67') && usable('grimaceshaketrend') && !usable('2026') && !usable('trending') && !usable('missingperson') && !usable('猫'));
});
test('hashtag ids give the creation day, and old hashtags cost no lookup', () => {
  // Real ids from the EnsembleData docs: the first two were in a post of 17 Nov 2022.
  const day = (id: string) => new Date(created(id)!).toISOString().slice(0, 10);
  assert.equal(day('7167087277317816366'), '2022-11-17'); assert.equal(day('1658490190488578'), '2020-02-14');
  assert.equal(created('3702'), 0); assert.equal(created(undefined), undefined); assert.equal(created('x'), undefined);
  const id = (daysAgo: number) => String(BigInt(Math.floor(NOW / 1000 - daysAgo * 86400)) << 32n);
  const by = (uid: string, ...tags: [string, string][]) => ({ aweme_info: { create_time: NOW / 1000 - 60, author: { uid }, statistics: { play_count: 5 }, text_extra: tags.map(([hashtag_name, hashtag_id]) => ({ hashtag_name, hashtag_id })) } });
  const found = candidates([by('a', ['tesla', '3702'], ['teslatok', '1658490190488578'], ['lastyear', id(300)], ['newfrog', id(2)]), by('b', ['newfrog', id(2)]), by('b', ['newfrog', id(2)])], NOW);
  assert.deepEqual([...found.keys()], ['newfrog']); assert.equal(found.get('newfrog')!.by.size, 2);
});
test('spends lookups only on hashtags that several people use, and re-checks a slow one once', async () => {
  const real = globalThis.fetch, asked: string[] = [], p = (uid: string, tag: string, play_count: number) => ({ aweme_info: { create_time: Date.now() / 1000 - 60, author: { uid }, statistics: { play_count }, text_extra: [{ hashtag_name: tag }] } });
  globalThis.fetch = (async (u: string) => {
    const url = new URL(u), q = url.searchParams;
    if (url.pathname.endsWith('get-used-units')) return Response.json({ data: { tiktok: 0 } });
    asked.push(url.pathname.endsWith('search') ? `search ${q.get('sorting')}` : q.get('name')!);
    return Response.json({ data: url.pathname.endsWith('search') ? { data: asked.length === 1 ? [p('a', 'onehit', 9999), p('b', 'shared', 5), p('c', 'shared', 5)] : [] } : { video_count: 3, posts: [] } });
  }) as typeof fetch;
  try {
    const s = ensembleSource('k'.repeat(16)), old = [{ tag: 'olddud', at: 0, score: 10 }];
    for (let i = 0; i < 7; i++) await s.poll(old);
    assert.deepEqual(asked, ['search 2', 'shared', 'olddud', 'search 1', 'search 2', 'search 1', 'search 2']); // never 'onehit', used by one person
    asked.length = 0; for (let i = 7; i < 11; i++) await s.poll([{ tag: 'riser', at: 0, score: 55 }]);
    for (let i = 11; i < 15; i++) await s.poll([{ tag: 'riser', at: 0, score: 55 }]);
    assert.equal(asked.filter(a => a === 'riser').length, 2); // a fast one is checked again and again
  } finally { globalThis.fetch = real; }
});
test('units: searches, looks, paces itself, and stops when they run out', async () => {
  const real = globalThis.fetch, asked: string[] = []; let used = 0, out = false;
  globalThis.fetch = (async (u: string) => {
    const url = new URL(u); assert.equal(url.searchParams.get('token'), 'k'.repeat(16));
    if (url.pathname.endsWith('get-used-units')) return Response.json({ data: { tiktok: used } });
    if (out) return Response.json({ detail: 'x' }, { status: 495 });
    used++; asked.push(url.pathname.split('/').slice(-2).join('/'));
    return Response.json({ data: url.pathname.endsWith('search') ? { data: ['a', 'b'].map(uid => ({ aweme_info: { create_time: Date.now() / 1000 - 60, author: { uid }, statistics: { play_count: 9 }, text_extra: [{ hashtag_name: 'tinytrend' }] } })) } : { video_count: 3, posts: [] } });
  }) as typeof fetch;
  try {
    const s = ensembleSource('k'.repeat(16), 5000);
    assert.deepEqual(await s.poll([]), []); assert.equal(s.everyMs, 3000); // quick while warming up
    assert.equal((await s.poll([]))[0].tag, 'tinytrend'); assert.deepEqual(asked, ['keyword/search', 'hashtag/recent-posts']);
    used = 4900; await s.poll([]); const left = 864e5 - Date.now() % 864e5; assert.ok(Math.abs(s.everyMs - Math.max(3000, left / (5000 - used))) < 5000);
    used = 30; const free = ensembleSource('k'.repeat(16)); await free.poll([]); assert.equal(free.everyMs, 150_000); assert.ok(free.onlyWhenOpen && !s.onlyWhenOpen);
    used = 5000; out = true; await assert.rejects(s.poll([]), (e: Error) => /units/.test(e.message) && !e.message.includes('kkk')); assert.ok(s.everyMs >= 60_000);
  } finally { globalThis.fetch = real; }
});
test('coins: Solana only, one per coin, deepest pool wins', async () => {
  const real = globalThis.fetch, pair = (chainId: string, address: string, name: string, symbol: string, usd: number, marketCap: number) => ({ chainId, baseToken: { address, name, symbol }, liquidity: { usd }, marketCap, pairCreatedAt: NOW - 3 * 3600_000 });
  globalThis.fetch = (async () => Response.json({ pairs: [pair('solana', 'A', 'Moo Deng', 'MOODENG', 10, 5), pair('solana', 'A', 'Moo Deng', 'MOODENG', 2e6, 24e6), pair('ethereum', 'B', 'moodeng', 'MOODENG', 1, 1), pair('solana', 'C', 'Something', 'ELSE', 1, 1)] })) as typeof fetch;
  try { const c = await findCoins('moodeng', NOW); assert.equal(c.length, 1); assert.equal(c[0].liq, '$2.0M'); assert.equal(c[0].age, '3h'); } finally { globalThis.fetch = real; }
});
