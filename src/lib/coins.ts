import type { Coin } from './types.ts';

const plain = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const usd = (n: number) => '$' + (n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n));
const old = (ms: number) => { const m = Math.max(0, Math.round(ms / 60_000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };

/** Solana coins already out for a hashtag, biggest first. DexScreener's search is free, needs no key and includes pump.fun. */
// ponytail: its search misses a coin whose name has spaces and whose ticker differs from the hashtag; add pump.fun's own search if that matters.
export async function findCoins(tag: string, now = Date.now()): Promise<Coin[]> {
  const want = plain(tag), r = await fetch(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(want)}`, { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  if (!r.ok) throw new Error(`DexScreener answered ${r.status}.`);
  const best = new Map<string, any>(); // one coin can trade in many pools: keep its deepest
  for (const p of (await r.json()).pairs ?? []) {
    const name = plain(p.baseToken?.name), id = p.baseToken?.address;
    if (p.chainId !== 'solana' || !id || !(name === want || plain(p.baseToken.symbol) === want || (want.length > 5 && name.includes(want)))) continue;
    if (!best.has(id) || (p.liquidity?.usd ?? 0) > (best.get(id).liquidity?.usd ?? 0)) best.set(id, p);
  }
  return [...best.values()].sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0)).map(p => ({
    id: p.baseToken.address, name: String(p.baseToken.name).slice(0, 40), ticker: String(p.baseToken.symbol).slice(0, 14), age: p.pairCreatedAt ? old(now - p.pairCreatedAt) : '?',
    mcap: p.marketCap ? usd(p.marketCap) : '?', liq: p.liquidity?.usd ? usd(p.liquidity.usd) : 'curve', image: String(p.info?.imageUrl ?? '').startsWith('https://') ? p.info.imageUrl : '',
  }));
}
