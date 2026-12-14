'use client';
import { useEffect, useState } from 'react';
import type { Feed } from './types.ts';

/** Live feed, starting from what the server rendered. The browser reconnects on its own if the line drops. */
export function useFeed(initial: Feed, paused = false) {
  const [feed, setFeed] = useState(initial), [online, setOnline] = useState(true);
  useEffect(() => {
    if (paused) return;
    const es = new EventSource('/api/stream');
    es.onmessage = e => { setFeed(JSON.parse(e.data)); setOnline(true); };
    es.onerror = () => setOnline(false);
    return () => es.close();
  }, [paused]);
  return { feed, online };
}

export const fmt = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n).toLocaleString('en-US');
export const pct = (n: number) => (n >= 0 ? '+' : '') + fmt(n) + '%';
export const ago = (t: number) => { const s = Math.round((Date.now() - t) / 1000); return s < 3 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`; };
export const age = (m: number) => m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${(m / 1440).toFixed(1)}d`;
