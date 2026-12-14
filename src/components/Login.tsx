'use client';
import { useEffect, useRef, useState } from 'react';
import { WALLETS, useWallet } from '../lib/wallet.tsx';
import { Icon } from './bits.tsx';

export function Login({ open, onClose, onDone, onGuest }: { open: boolean; onClose(): void; onDone(): void; onGuest?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), { connect } = useWallet();
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState('');
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) { setError(''); setBusy(null); d.showModal(); } else if (!open && d.open) d.close();
  }, [open]);

  async function pick(id: string, name: string) {
    setBusy(id); setError('');
    try { await connect(id); onDone(); }
    catch (e) { setError((e as { code?: number }).code === 4001 ? `You closed the ${name} request. Pick a wallet to try again.` : (e as Error).message || `${name} did not connect. Try again.`); }
    setBusy(null);
  }
  return <dialog ref={ref} className="login" aria-labelledby="login-t" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div className="in"><header><h2 id="login-t">Connect your wallet</h2><button className="ib" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
      <ul>{open && WALLETS.map(w => w.find(window)
        ? <li key={w.id}><button disabled={!!busy} onClick={() => pick(w.id, w.name)}><b>{w.name}</b><span>{busy === w.id ? 'Waiting for approval…' : 'Connect'}</span></button></li>
        : <li key={w.id}><a href={w.get} target="_blank" rel="noopener"><b>{w.name}</b><span>Install</span></a></li>)}</ul>
      {error && <p className="bad" role="alert">{error}</p>}
      <p className="small mid">We only see your public address. Connecting cannot move your funds.</p>
      {onGuest && <button className="guest" onClick={onGuest}>Watch the feed without a wallet</button>}</div>
  </dialog>;
}
