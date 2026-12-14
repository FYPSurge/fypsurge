'use client';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TIERS, type Feed, type Trend } from '../lib/types.ts';
import { ago, fmt, useFeed } from '../lib/useFeed.ts';
import { short, useWallet } from '../lib/wallet.tsx';
import { ClipVideo, Comet, Icon, Logo, calm } from './bits.tsx';
import { Login } from './Login.tsx';
import { Coins, Stats, Ticket, coinLine, noCoin } from './Ticket.tsx';

const EASE = 'cubic-bezier(.16,1,.3,1)';
const entries = (f: Feed) => f.trends.map(t => ({ tag: t.tag, at: t.enteredAt }));

function Card({ t, play, onVamp }: { t: Trend; play: boolean; onVamp(): void }) {
  return <article className="card" data-tag={t.tag}>
    <div className="vids">{t.clips.map((c, i) => <a key={i} href={c.id ? `https://www.tiktok.com/@${c.by}/video/${c.id}` : `https://www.tiktok.com/tag/${encodeURIComponent(t.tag)}`} target="_blank" rel="noopener" aria-label={`#${t.tag} on TikTok`}><ClipVideo clip={c} play={play} /><span><b>@{c.by}</b>{fmt(c.views)} views</span></a>)}</div>
    <div className="inf"><div className="hl" style={{ '--n': t.tag.length + 1 } as React.CSSProperties}><h2>#{t.tag}</h2><div className={`big ${t.tier === 3 ? 'boom' : ''}`} role="img" aria-label={`Surge score ${t.score}`}>{t.score}</div></div>
      <p className="when mid" suppressHydrationWarning>{`${t.tier ? `${TIERS[t.tier]}, ${ago(t.enteredAt)}` : `Watching, not trending yet. Checked ${ago(t.readAt)}`}${t.tier && Date.now() - t.readAt > 20 * 60_000 ? `. Numbers from ${ago(t.readAt)}` : ''}`}</p><Stats t={t} /><Comet values={t.series} hot={t.tier === 3} label="Posts over the last six hours" /></div>
    <div className="rl"><button className="go" onClick={onVamp}>Create coin</button><div><h3>{coinLine(t)}</h3>{t.coins?.length ? <Coins t={t} /> : <p className="first mid">{noCoin(t)}</p>}</div></div>
  </article>;
}

export function FeedPage({ initial }: { initial: Feed }) {
  const [paused, setPaused] = useState(false), { feed, online } = useFeed(initial, paused), { address, disconnect } = useWallet();
  const [q, setQ] = useState(''), [sound, setSound] = useState(false), [login, setLogin] = useState(false), [picked, setPicked] = useState<string | null>(null), [open, setOpen] = useState(false);
  const [order, setOrder] = useState(() => entries(initial));
  const list = useRef<HTMLDivElement>(null), tops = useRef(new Map<string, number>()), audio = useRef<AudioContext | null>(null);

  const seen = new Map(order.map(o => [o.tag, o.at])), fresh = entries(feed).filter(i => seen.get(i.tag) !== i.at);
  const reveal = () => setOrder(entries(feed));
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!fresh.length) return;
    // Never move cards while someone is reading further down, launching, or about to press a button.
    if (order.length && (scrollY > 80 || open || list.current?.querySelector('.go:hover, .vids a:hover'))) return;
    const a = audio.current;
    if (sound && a && fresh.some(i => by.get(i.tag)?.tier)) { // watched hashtags arrive quietly
      const o = a.createOscillator(), g = a.createGain(), n = a.currentTime, f = feed.trends[0]?.tier === 3 ? 760 : 520;
      o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f * 1.5, n + 0.1); g.gain.setValueAtTime(0.07, n); g.gain.exponentialRampToValueAtTime(0.001, n + 0.35);
      o.connect(g).connect(a.destination); o.start(); o.stop(n + 0.36);
    }
    reveal();
  }, [feed]); // eslint-disable-line react-hooks/exhaustive-deps

  const key = order.map(o => o.tag + o.at).join();
  useLayoutEffect(() => { // new cards drop in, the rest slide down
    const now = new Map<string, number>(), quiet = !tops.current.size || calm();
    for (const e of list.current!.children as HTMLCollectionOf<HTMLElement>) {
      const tag = e.dataset.tag!, at = e.offsetTop, was = tops.current.get(tag); now.set(tag, at);
      if (quiet || at === was) continue;
      if (was === undefined || at < was) e.animate([{ opacity: 0, transform: 'translateY(-28px) scale(.985)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 700, easing: EASE });
      else e.animate([{ transform: `translateY(${was - at}px)` }, { transform: 'none' }], { duration: 700, easing: EASE });
    }
    tops.current = now;
  }, [key, q]);

  const by = new Map(feed.trends.map(t => [t.tag, t]));
  const terms = q.toLowerCase().split(',').map(s => s.trim().replace(/^[#$]/, '')).filter(Boolean);
  const shown = order.map(o => by.get(o.tag)).filter((t): t is Trend => !!t && (!terms.length || terms.some(s => t.tag.includes(s) || t.coins?.some(c => `${c.ticker} ${c.name}`.toLowerCase().includes(s)))));
  const last = useRef<Trend>(undefined), current = picked ? by.get(picked) ?? (last.current?.tag === picked ? last.current : undefined) : undefined;
  useEffect(() => { last.current = current; }); // an open launch stays open when its hashtag cools down and leaves the feed

  function theme() {
    const light = document.documentElement.classList.toggle('light');
    try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch {}
    dispatchEvent(new Event('themechange')); // charts repaint
  }
  function alerts() { audio.current ??= new AudioContext(); audio.current.resume(); setSound(!sound); }

  return <>
    <header className="top"><Link href="/" aria-label="FYPSurge home"><Logo /></Link>
      <label className="find"><Icon name="search" /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search hashtags or tickers" aria-label="Search hashtags or tickers" /></label>
      <p className={`live ${online && !paused && !(feed.restUntil > Date.now()) ? '' : 'stale'}`} role="status" suppressHydrationWarning title={feed.restUntil > Date.now() ? "Today's TikTok lookups are used up. The numbers below are from the last check." : undefined}><i />{paused ? 'Paused' : !online ? 'Reconnecting' : feed.demo ? 'Live, demo data' : feed.restUntil > Date.now() ? `Back at ${new Date(feed.restUntil).toISOString().slice(11, 16)} UTC` : 'Live'}</p>
      <p className="stats" aria-label="Site activity">
        <span className="chip"><i className="pulse" aria-hidden="true" /><b key={`o${feed.online}`}>{fmt(feed.online ?? 0)}</b><em>watching</em></span>
        <span className="chip"><Icon name="coin" /><b key={`l${feed.launched}`}>{fmt(feed.launched ?? 0)}</b><em>{feed.launched === 1 ? 'coin launched' : 'coins launched'}</em></span>
      </p>
      <button className="ib" aria-label="Switch light or dark" title="Light or dark" onClick={theme}><Icon name="theme" /></button>
      <button className="ib snd" aria-label="Alert sounds" aria-pressed={sound} title="Alert sounds" onClick={alerts}><Icon name={sound ? 'on' : 'off'} /></button>
      <button className="ib" aria-label={paused ? 'Resume' : 'Pause'} title={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(!paused)}><Icon name={paused ? 'play' : 'pause'} /></button>
      {address ? <button className="wal" title="Disconnect wallet" onClick={disconnect}>{short(address)}</button> : <button className="wal" onClick={() => setLogin(true)}>Connect wallet</button>}
    </header>
    <main className="page"><h1 className="sr">Live hashtags</h1>
      <div className="feed" ref={list}>{shown.map(t => <Card key={t.tag} t={t} play={!paused} onVamp={() => { setPicked(t.tag); setOpen(true); }} />)}</div>
      {!shown.length && <p className="none"><b>{terms.length ? 'No hashtags match' : 'Nothing is surging right now'}</b>{terms.length ? 'Try a shorter search.' : feed.restUntil > Date.now() ? `Today's TikTok checks are used up. New hashtags start arriving after ${new Date(feed.restUntil).toISOString().slice(11, 16)} UTC.` : 'New hashtags appear here the moment they take off.'}</p>}
    </main>
    {fresh.length > 0 && !open && <button className="new" onClick={() => { reveal(); scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }}>Show {fresh.length} new</button>}
    {current && <Ticket key={current.tag} trend={current} open={open} onClose={close} onLogin={() => setLogin(true)} />}
    <Login open={login} onClose={() => setLogin(false)} onDone={() => setLogin(false)} />
  </>;
}
