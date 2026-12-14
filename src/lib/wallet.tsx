'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { VersionedTransaction } from '@solana/web3.js';

// Talks to the wallet extension directly. It asks for the public address and for signatures; keys never leave the wallet.
type Provider = { publicKey?: { toString(): string } | null; connect(o?: { onlyIfTrusted?: boolean }): Promise<unknown>; disconnect(): Promise<void>;
  signTransaction(tx: VersionedTransaction): Promise<VersionedTransaction> };
type WalletWindow = Window & { phantom?: { solana?: Provider }; solflare?: Provider; backpack?: Provider };

export const WALLETS = [
  { id: 'phantom', name: 'Phantom', get: 'https://phantom.com/download', find: (w: WalletWindow) => w.phantom?.solana },
  { id: 'solflare', name: 'Solflare', get: 'https://www.solflare.com/download/', find: (w: WalletWindow) => w.solflare },
  { id: 'backpack', name: 'Backpack', get: 'https://backpack.app/download', find: (w: WalletWindow) => w.backpack },
];
const KEY = 'wallet';
const save = (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch {} };

const Ctx = createContext<{ address: string | null; connect(id: string, quiet?: boolean): Promise<string>; disconnect(): Promise<void>; sign(tx: VersionedTransaction): Promise<VersionedTransaction> }>(null!);
export const useWallet = () => useContext(Ctx);
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [on, setOn] = useState<{ id: string; address: string } | null>(null);

  const connect = useCallback(async (id: string, quiet = false) => {
    const p = WALLETS.find(w => w.id === id)?.find(window);
    if (!p) throw new Error('That wallet is not installed in this browser.');
    await p.connect(quiet ? { onlyIfTrusted: true } : undefined);
    const address = p.publicKey?.toString();
    if (!address) throw new Error('The wallet did not share an address. Unlock it and try again.');
    setOn({ id, address }); save(id);
    return address;
  }, []);
  const disconnect = useCallback(async () => {
    const p = WALLETS.find(w => w.id === on?.id)?.find(window);
    setOn(null); save(null);
    await p?.disconnect().catch(() => {});
  }, [on]);
  /** The wallet shows the transaction and signs it, or throws if the user says no. */
  const sign = useCallback(async (tx: VersionedTransaction) => {
    const p = WALLETS.find(w => w.id === on?.id)?.find(window);
    if (!p || !on) throw new Error('Connect your wallet first.');
    if (p.publicKey?.toString() !== on.address) throw new Error('Your wallet switched accounts. Reconnect it and try again.');
    return p.signTransaction(tx);
  }, [on]);

  useEffect(() => { // reconnect without a prompt if this site was approved before
    let id: string | null = null; try { id = localStorage.getItem(KEY); } catch {}
    if (id) connect(id, true).catch(() => save(null));
  }, [connect]);

  return <Ctx value={{ address: on?.address ?? null, connect, disconnect, sign }}>{children}</Ctx>;
}
