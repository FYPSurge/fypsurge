'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Feed, Trend } from '../lib/types.ts';
import { pct, useFeed } from '../lib/useFeed.ts';
import { useWallet } from '../lib/wallet.tsx';
import { ClipVideo, Logo, calm, drawComet } from './bits.tsx';
import { Login } from './Login.tsx';
import { coinLine } from './Ticket.tsx';

/** Lets the stylesheet size a hashtag so it always fits on one line. */
const letters = (t: Trend) => ({ '--n': t.tag.length + 1 }) as React.CSSProperties;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
/** Six bars rise behind the label on hover. */
const Bars = () => <>{Array.from({ length: 6 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</>;

function Hero({ cast, children }: { cast: Trend[]; children: React.ReactNode }) {
  const cv = useRef<HTMLCanvasElement>(null), tag = useRef<HTMLDivElement>(null), live = useRef(cast), [state, setState] = useState('');
  useEffect(() => { live.current = cast; });
  useEffect(() => {
    let stop: (() => void) | undefined, gone = false;
    import('../lib/city.ts').then(({ city }) => {
      if (gone) return;
      stop = city(cv.current!, tag.current!, { names: () => live.current.map(t => [t.tag, t.score]), still: calm(), onPlay: () => setState('on played') });
      setState('on');
    }).catch(() => { if (!gone) setState('flat'); }); // no WebGL 2: the stylesheet shows a picture of the scene instead
    return () => { gone = true; stop?.(); };
  }, []);
  return <section className={`hero ${state}`}>
    <canvas ref={cv} aria-hidden="true" />
    <div className="tag" ref={tag} aria-hidden="true"><span /><b /></div>
    <header><Logo /></header>
    <div className="copy"><h1>Be early to every hashtag</h1><p>FYPSurge spots the ones taking off on TikTok while they’re still small, so you can launch the coin first.</p>{children}</div>
    <p className="hint" aria-hidden="true" />
  </section>;
}

function Rows({ trends }: { trends: Trend[] }) {
  const [on, setOn] = useState(1), [touch, setTouch] = useState(false);
  useEffect(() => setTouch(matchMedia('(hover: none)').matches), []);
  return <section className="rows" aria-labelledby="now"><h2 id="now">Blowing up right now</h2>
    <ul>{trends.map((t, i) => <li key={t.tag} className={i === on ? 'on' : ''}><Link href="/app" onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)}>
      <ClipVideo clip={t.clips[0]} play={touch || i === on} /><span className="huge fit" style={letters(t)}>#{t.tag}</span><span className="num"><b className={t.growth >= 0 ? 'pos' : 'neg'}>{pct(t.growth)}</b><small>{coinLine(t)}</small>{t.clips[0].id && <small>Clip by @{t.clips[0].by}</small>}</span><span className="huge sc">{t.score}</span></Link></li>)}</ul>
  </section>;
}

// One invented hashtag: quiet, then it doubles and doubles. You hear about it at bar 15, everyone else at bar 34.
const CURVE = Array.from({ length: 48 }, (_, i) => (3 + 97 / (1 + Math.exp(-(i - 33) / 4.2))) * (0.93 + 0.07 * Math.sin(i * 2.3)) + Math.max(0, i - 14) * 0.5);
const YOU = 15, THEM = 34;

function HeadStart() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; let g = calm() ? 1 : 0, raf = 0, t0 = 0;
    const draw = () => drawComet(cv, CURVE, { lit: [YOU, THEM], hot: true, grow: g });
    const step = (t: number) => { t0 ||= t; g = 1 - (1 - clamp((t - t0) / 1600)) ** 3; draw(); if (g < 1) raf = requestAnimationFrame(step); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); if (g < 1) raf = requestAnimationFrame(step); } }, { threshold: 0.35 });
    const ro = new ResizeObserver(draw); ro.observe(cv); io.observe(cv);
    return () => { io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  const at = (i: number) => ({ '--x': `${i / CURVE.length * 100}%` }) as React.CSSProperties;
  return <section className="start"><h2 className="huge">Be there before the trend is</h2>
    <p className="wide">We score every hashtag on how fast it doubles, not how big it already is. That is the part you can still be early to.</p>
    <div className="plot"><canvas ref={ref} role="img" aria-label="Illustration: posts on a hashtag stay low, then climb steeply. You see it as the climb begins, long before it peaks." />
      <p className="mark you" style={at(YOU)}><b>You see it here</b></p><p className="mark" style={at(THEM)}><b>Everyone else sees it here</b></p></div>
    <p className="small mid">Illustration, not a real hashtag.</p></section>;
}

export function Landing({ initial }: { initial: Feed }) {
  const router = useRouter(), { address } = useWallet(), { feed } = useFeed(initial), [login, setLogin] = useState(false);
  // The line-up is picked once so nothing jumps under the pointer; its numbers stay live.
  const [tags] = useState(() => {
    const hot = [...initial.trends].filter(t => t.clips[0]).sort((a, b) => b.score - a.score), lead = hot.find(t => !t.coins?.length) ?? hot[0];
    return lead ? [lead, ...hot.filter(t => t !== lead)].map(t => t.tag) : [];
  });
  const by = new Map([...initial.trends, ...feed.trends].map(t => [t.tag, t])), cast = tags.map(t => by.get(t)!);
  const rising = cast.filter(t => t.tier); // hashtags that are only being watched are not blowing up
  const enter = () => router.push('/app');
  const cta = <div className="cta">{address ? <Link className="btn" href="/app">Open the feed<Bars /></Link>
    : <><button className="btn" onClick={() => setLogin(true)}>Connect wallet<Bars /></button><Link className="btn alt" href="/app">Watch the feed<Bars /></Link></>}</div>;

  return <div className="land">
    <Hero cast={cast.slice(0, 4)}>{cta}</Hero>
    <main>
      {rising.length > 0 && <Rows trends={rising.slice(0, 6)} />}
      <HeadStart />
      <section className="keys"><h2 className="huge">Your wallet signs. We never hold your keys.</h2>
        <p className="wide">Phantom, Solflare or Backpack. Every launch opens in your own wallet for you to approve or reject. We never ask for a seed phrase, and we can’t move your funds.</p></section>
      <section className="end"><div><h2 className="huge">Be early to the next one</h2>{cta}</div><img src="/chrome.webp" alt="" width="900" height="900" loading="lazy" /></section>
    </main>
    <footer><p>{feed.demo && 'The hashtags, creators, coins and numbers on this page are demo data over stock clips. '}Meme coins can go to zero. Nothing here is financial advice or a promise of returns. Do your own research. Not affiliated with TikTok.</p></footer>
    <Login open={login} onClose={() => setLogin(false)} onDone={enter} onGuest={enter} />
  </div>;
}
