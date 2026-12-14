'use client';
import { useEffect, useRef, useState } from 'react';
import { TIERS, type Trend } from '../lib/types.ts';
import { age, fmt, pct } from '../lib/useFeed.ts';
import { short, useWallet } from '../lib/wallet.tsx';
import type { Keypair, VersionedTransaction } from '@solana/web3.js';
import { Comet, Icon, fit } from './bits.tsx';

export const coinLine = (t: Trend) => !t.coins ? 'Checking for coins' : t.coins.length ? `${t.coins.length} coin${t.coins.length > 1 ? 's' : ''} already out` : 'No coin found';
export const noCoin = (t: Trend) => t.coins ? 'Nothing matching on DexScreener, which includes pump.fun. Brand new coins can take a few minutes to show.' : 'This takes a few seconds.';
export const Stats = ({ t }: { t: Trend }) => <dl className="st">
  {t.tier ? <div><dt>Growth</dt><dd className={t.growth >= 0 ? 'pos' : 'neg'}>{pct(t.growth)}</dd></div> : <div><dt>Views</dt><dd>{fmt(t.views)}</dd></div>}<div><dt>{t.videos === 1 ? 'Video' : 'Videos'}</dt><dd>{fmt(t.videos)}</dd></div><div><dt>{t.creators === 1 ? 'Creator' : 'Creators'}</dt><dd>{fmt(t.creators)}</dd></div></dl>;
export const Coins = ({ t }: { t: Trend }) => <ul className="coins">{t.coins?.slice(0, 4).map(c => <li key={c.id ?? c.ticker}>{c.image ? <img src={c.image} alt="" loading="lazy" /> : <i />}
  <div><b>{c.name}</b><span className="small mid">${c.ticker}, {c.age} old</span></div><div className="r">{c.mcap}<br /><span className="small mid">{c.liq === 'curve' ? 'on the curve' : `${c.liq} liq`}</span></div></li>)}</ul>;

/** Placeholder coin art drawn from the hashtag. Never a frame of somebody's video. */
function drawArt(c: CanvasRenderingContext2D, w: number, tag: string, file: HTMLImageElement | null) {
  if (!w) return;
  if (file) { const k = Math.max(w / file.width, w / file.height); c.drawImage(file, (w - file.width * k) / 2, (w - file.height * k) / 2, file.width * k, file.height * k); return; }
  const seed = [...tag].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7), arms = 7 + seed % 4;
  c.fillStyle = `oklch(.6 .19 ${seed * 47 % 360})`; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.lineCap = 'round'; c.lineWidth = w * 0.115;
  for (let i = 0; i < arms; i++) {
    c.save(); c.rotate(seed * 0.4 + i / arms * Math.PI * 2);
    const len = w * (0.27 + 0.1 * Math.abs(Math.sin(i * 1.7 + seed))), g = c.createLinearGradient(0, -w * 0.06, 0, -len);
    g.addColorStop(0, '#fff0'); g.addColorStop(0.85, '#fff'); c.strokeStyle = g; c.beginPath(); c.moveTo(0, -w * 0.12); c.lineTo(0, -len); c.stroke(); c.restore();
  }
}

type Quote = { tx: string; network: string; mint: string; costSol: number; devBuySol: number; platformFeeSol: number; lastValidBlockHeight: number; at: number };
const sol = (n: number) => `${n.toLocaleString('en', { maximumFractionDigits: 6 })} SOL`;
const fromB64 = (s: string) => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

export function Ticket({ trend: t, open, onClose, onLogin }: { trend: Trend; open: boolean; onClose(): void; onLogin(): void }) {
  const { address, sign } = useWallet(), panel = useRef<HTMLElement>(null), art = useRef<HTMLCanvasElement>(null), form = useRef<HTMLFormElement>(null);
  const coinKey = useRef<Keypair | null>(null), signed = useRef<VersionedTransaction | null>(null);
  const [phase, setPhase] = useState<'edit' | 'busy' | 'review' | 'done'>('edit'), [quote, setQuote] = useState<Quote | null>(null);
  const [links, setLinks] = useState<{ coin?: string; explorer?: string } | null>(null);
  const [name, setName] = useState((t.tag.charAt(0).toUpperCase() + t.tag.slice(1)).slice(0, 32));
  const [ticker, setTicker] = useState(t.tag.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 10));
  const [buy, setBuy] = useState('0'), [file, setFile] = useState<HTMLImageElement | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null), [hover, setHover] = useState(-1);
  // Suggested from the meme's hashtag, never from its videos: TikToks are linked, not copied.
  const [prompt, setPrompt] = useState(`funny cartoon mascot for the #${t.tag} meme, round meme coin logo, bold flat colors, centered, plain background, no text`), [ai, setAi] = useState(false), [frame, setFrame] = useState(0);

  useEffect(() => { const { c, w } = fit(art.current!); drawArt(c, w, t.tag, file); }, [t.tag, file]);
  /** Any change after the review throws the review away, so what you sign is always what you see. */
  const edited = () => { if (phase === 'review' || phase === 'done') { setPhase('edit'); setQuote(null); setNote(null); setLinks(null); signed.current = null; } };
  useEffect(edited, [file, address]); // eslint-disable-line react-hooks/exhaustive-deps
  const suggested = useRef(false); // first open only: the top video's frame is the suggested image
  useEffect(() => { if (open && !suggested.current && !file) { suggested.current = true; pickFrame(); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return; const back = document.activeElement as HTMLElement | null; panel.current!.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose(); };
    addEventListener('keydown', key); return () => { removeEventListener('keydown', key); back?.focus?.({ preventScroll: true }); };
  }, [open, onClose]);

  function upload(f?: Blob) {
    if (!f) return; const im = new Image();
    im.onload = () => { setFile(im); URL.revokeObjectURL(im.src); }; im.onerror = () => setNote({ text: 'That file is not an image we can read.', bad: true });
    im.src = URL.createObjectURL(f);
  }
  /** The cover frame of the hashtag's top videos, most fitting first; each click moves to the next video. */
  async function pickFrame() {
    setNote({ text: 'Getting a frame from the top video.' });
    try {
      const r = await fetch(`/api/frame?tag=${encodeURIComponent(t.tag)}&i=${frame}`);
      if (!r.ok) return setNote({ text: (await r.json().catch(() => null))?.error ?? 'Could not get a video frame.', bad: true });
      const by = r.headers.get('x-clip-by') ?? 'someone', count = Number(r.headers.get('x-clip-count')) || 1;
      upload(await r.blob()); setFrame(frame + 1);
      setNote({ text: `Frame from @${by}'s TikTok (video ${frame % count + 1} of ${count}). Click again for the next one. Using it is your call: the video belongs to its creator.` });
    } catch { setNote({ text: 'Could not reach FYPSurge. Check your connection and try again.', bad: true }); }
  }

  async function makeArt() {
    if (!prompt.trim()) return setNote({ text: 'Describe the image first.', bad: true });
    setAi(true); setNote({ text: 'Drawing an AI image. This can take up to a minute.' });
    try {
      const r = await fetch(`/api/art?prompt=${encodeURIComponent(prompt.trim())}&seed=${Math.floor(Math.random() * 1e9)}`);
      if (!r.ok) return setNote({ text: (await r.json().catch(() => null))?.error ?? 'The image service did not answer.', bad: true });
      upload(await r.blob()); setNote({ text: 'AI image ready. Make another, or launch with this one.' });
    } catch { setNote({ text: 'Could not reach FYPSurge. Check your connection and try again.', bad: true }); }
    finally { setAi(false); }
  }

  /** The image stored with the coin: the art at 512 px as PNG. Uploads are cropped square and lose their metadata. */
  const png = () => new Promise<Blob>((ok, no) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; drawArt(cv.getContext('2d')!, 512, t.tag, file);
    cv.toBlob(b => b ? ok(b) : no(new Error('Could not make the coin image.')), 'image/png');
  });

  async function review() {
    setPhase('busy'); setNote({ text: 'Preparing the launch and checking the exact cost.' });
    try {
      const { Keypair } = await import('@solana/web3.js'), kp = Keypair.generate(); // the coin's own key: made here, never sent anywhere
      const fd = new FormData(form.current!);
      fd.set('user', address!); fd.set('mint', kp.publicKey.toBase58()); fd.set('image', await png(), 'coin.png');
      const r = await fetch('/api/vamp', { method: 'POST', body: fd }), j = await r.json().catch(() => ({ error: 'The server sent back something unexpected.' }));
      if (!r.ok) { setPhase('edit'); return setNote({ text: j.error, bad: true }); }
      coinKey.current = kp; setQuote({ ...j, at: Date.now() }); setPhase('review');
      setNote({ text: 'Meme coin: no promise of returns, not financial advice. Do your own research. Check the numbers, then sign.' });
    } catch { setPhase('edit'); setNote({ text: 'Could not reach FYPSurge. Check your connection and try again.', bad: true }); }
  }

  async function signIt(q: Quote) {
    if (Date.now() - q.at > 45_000) return review(); // the network only accepts a transaction for about a minute
    setPhase('busy'); setNote({ text: 'Confirm in your wallet.' });
    try {
      const { VersionedTransaction } = await import('@solana/web3.js'), tx = VersionedTransaction.deserialize(fromB64(q.tx)), keys = tx.message.staticAccountKeys;
      // Never sign what was not asked for: your wallet pays, and the coin is the one made in this browser.
      if (keys[0]?.toBase58() !== address || !keys.some(k => k.equals(coinKey.current!.publicKey))) throw new Error('mismatch');
      const done = await sign(tx); // the wallet signs first, then the coin's key, as Phantom asks
      done.sign([coinKey.current!]);
      if (done.signatures.some(x => x.every(b => b === 0))) throw new Error('unsigned');
      signed.current = done;
      await send(done, q); // never throws: its errors are about the network, not the wallet
    } catch (e) {
      setPhase('review');
      const m = (e as Error)?.message ?? '', cancel = (e as { code?: number })?.code === 4001 || /reject|cancel|denied/i.test(m);
      setNote({ text: cancel ? 'You cancelled in your wallet. Nothing was sent.' : m === 'mismatch' ? 'The launch did not match what you asked for, so it was not signed.'
        : m.includes('switched accounts') ? m : 'Your wallet could not sign this. Nothing was sent.', bad: true });
    }
  }

  /** Hands the signed launch to the server, which passes it to Solana unchanged and waits for confirmation. */
  async function send(tx: VersionedTransaction, q: Quote) {
    setNote({ text: 'Sending to Solana and waiting for confirmation. This can take up to a minute.' });
    try {
      const r = await fetch('/api/vamp/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tx: toB64(tx.serialize()), lastValidBlockHeight: q.lastValidBlockHeight }) });
      const j = await r.json().catch(() => ({ error: 'The server sent back something unexpected. Check your wallet before trying again.' }));
      setLinks(j.explorer ? { coin: r.ok ? j.coin : undefined, explorer: j.explorer } : null);
      if (r.ok) { setPhase('done'); return setNote({ text: `$${ticker} is live${q.network === 'mainnet' ? '' : ' on devnet'}.` }); }
      setPhase('edit'); setQuote(null); setNote({ text: j.error, bad: true });
    } catch {
      setPhase('edit'); setQuote(null); setNote({ text: 'Lost the connection while sending. Check your wallet before trying again.', bad: true });
    }
  }

  function launch(e: React.FormEvent) {
    e.preventDefault(); if (!address) return onLogin();
    if (phase === 'busy' || phase === 'done') return;
    if (phase === 'review' && quote) return void signIt(quote);
    const n = Number(buy);
    if (!name.trim()) return setNote({ text: 'Give the coin a name.', bad: true });
    if (!ticker) return setNote({ text: 'Give the coin a ticker.', bad: true });
    if (!buy.trim() || !(n >= 0 && n <= 85)) return setNote({ text: 'Dev buy must be between 0 and 85 SOL.', bad: true });
    void review();
  }
  const back = (35 - hover) * 10;
  return <aside ref={panel} tabIndex={-1} className={`tick ${open ? 'open' : ''}`} aria-label={`Launch ticket for #${t.tag}`} inert={!open}>
    <div className="scr">
      <div className="tt"><div><h2><a className="tl" href={`https://www.tiktok.com/tag/${encodeURIComponent(t.tag)}`} target="_blank" rel="noopener noreferrer" title="Open on TikTok">#{t.tag}<Icon name="out" /></a></h2><p className="mid">Surge <b className={t.tier === 3 ? 'hot' : 'ink'}>{t.score}</b>, {TIERS[t.tier].toLowerCase()}, {age(t.ageMin)} old</p></div><button className="ib" aria-label="Close" onClick={onClose}><Icon name="close" /></button></div>
      <Comet values={t.series} hot={t.tier === 3} hover={hover} onHover={setHover} label="Posts every ten minutes over the last six hours" />
      <div className="ax small mid"><span>{hover < 0 ? '6h ago' : `${fmt(t.series[hover])} posts`}</span><span>{hover < 0 || !back ? 'Now' : `${Math.floor(back / 60)}h ${back % 60}m ago`}</span></div>
      <Stats t={t} />
      <section className="sec"><h3>{coinLine(t)}</h3>{t.coins?.length ? <Coins t={t} /> : <p className="first mid">{noCoin(t)}</p>}</section>
      <form ref={form} id="launch" className="sec" onSubmit={launch} onInput={edited} noValidate><h3>Launch a coin</h3>
        <div className="mk"><div className="img"><canvas ref={art} role="img" aria-label="Coin image" /><div>
          <button type="button" aria-label="Use a frame from the top video" title="Frame from the top video" onClick={pickFrame}><Icon name="film" /></button>
          <label className="up" title="Upload image"><Icon name="up" /><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Upload image" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label></div></div>
          <div className="f"><label className="inp"><span>Name</span><input name="name" value={name} maxLength={32} onChange={e => setName(e.target.value)} /></label>
            <label className="inp"><span>Ticker</span><input name="ticker" value={ticker} maxLength={10} onChange={e => setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label></div></div>
        <div className="ai"><label className="inp"><span>AI image</span><input aria-label="AI image prompt" title="Suggested from the hashtag. Change it to anything." value={prompt} maxLength={300} onChange={e => setPrompt(e.target.value)} /></label>
          <button type="button" className="pre" onClick={makeArt} disabled={ai} aria-busy={ai}>{ai ? 'Drawing…' : 'Make'}</button></div>
        <div className="buy"><label className="inp"><span>Dev buy</span><input name="devBuy" inputMode="decimal" aria-label="Dev buy in SOL" value={buy} onChange={e => setBuy(e.target.value)} /></label>
          {['0.5', '1', '2', '5'].map(v => <button key={v} type="button" className={`pre ${Number(buy) === +v ? 'on' : ''}`} onClick={() => { setBuy(v); edited(); }}>{v}</button>)}</div>
        <details><summary><Icon name="next" />Description and links</summary><textarea name="description" rows={2} maxLength={280} aria-label="Description" defaultValue={`#${t.tag} is taking over TikTok right now.`} />
          {[['X', 'twitter', ''], ['Telegram', 'telegram', ''], ['Website', 'website', `https://www.tiktok.com/tag/${encodeURIComponent(t.tag)}`]].map(([l, k, v]) => <label key={k} className="inp"><span>{l}</span><input name={k} type="url" placeholder="Optional, https://" defaultValue={v} /></label>)}</details>
      </form></div>
    <div className="ft">
      {quote && phase !== 'edit' && <dl className="rv" aria-label="What you are signing">
        <div><dt>Network</dt><dd>{quote.network === 'mainnet' ? 'Solana' : 'Devnet (test, no real SOL)'}</dd></div>
        <div><dt>Dev wallet</dt><dd title={address ?? ''}>{address ? short(address) : ''}</dd></div>
        <div><dt>Dev buy</dt><dd>{sol(quote.devBuySol)}</dd></div>
        <div><dt>Platform fee</dt><dd>{quote.platformFeeSol ? sol(quote.platformFeeSol) : 'None'}</dd></div>
        <div><dt>Network fee and account rent</dt><dd>{sol(quote.costSol - quote.devBuySol)}</dd></div>
        <div className="tot"><dt>Total from your wallet</dt><dd>{sol(quote.costSol)}</dd></div>
        {quote.network !== 'mainnet' && <p className="small mid">Put your wallet on devnet (testnet mode) before signing.</p>}
      </dl>}
      <button className="go" form="launch" disabled={phase === 'busy' || phase === 'done'} aria-busy={phase === 'busy'}>
        {!address ? 'Connect wallet to launch' : phase === 'busy' ? 'Working…' : phase === 'review' && quote ? `Sign in wallet, ${sol(quote.costSol)}` : phase === 'done' ? `$${ticker} launched` : `Launch $${ticker || 'TICKER'}`}</button>
      <p role="status" className={note?.bad ? 'bad' : ''}>{note?.text ?? 'You sign in your own wallet. Meme coins can go to zero.'}</p>
      {links && <p className="lk">{links.coin && <a href={links.coin} target="_blank" rel="noopener noreferrer">View the coin</a>}{links.explorer && <a href={links.explorer} target="_blank" rel="noopener noreferrer">Transaction on Solscan</a>}</p>}</div>
  </aside>;
}
