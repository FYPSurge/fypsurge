'use client';
import { useEffect, useRef, useState } from 'react';
import type { Clip } from '../lib/types.ts';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Match a canvas to its box at screen resolution and clear it. */
export function fit(cv: HTMLCanvasElement) {
  const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d')!; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
  return { c, w, h };
}

// The mark comes from logo/build.mjs (logo/path.txt).
const MARK = 'M25.59,99.74C26.34 99.78 28.26 100.01 29.43 99.72C30.6 99.42 31.77 98.66 32.62 97.98C33.48 97.31 34.04 96.65 34.54 95.66C35.04 94.67 35.35 93.29 35.64 92.05C35.94 90.81 36.03 89.39 36.31 88.21C36.59 87.04 36.74 85.87 37.33 85.02C37.92 84.17 38.71 83.48 39.84 83.1C40.97 82.72 42.67 82.81 44.13 82.75C45.59 82.69 47.17 82.69 48.6 82.75C50.03 82.81 51.69 82.62 52.69 83.1C53.7 83.59 54.38 84.59 54.65 85.66C54.91 86.72 54.46 88.21 54.29 89.49C54.12 90.77 53.64 92.05 53.64 93.33C53.64 94.61 53.85 96.18 54.29 97.16C54.73 98.14 55.3 98.72 56.27 99.19C57.24 99.65 58.93 100.01 60.1 99.96C61.27 99.91 62.34 99.45 63.3 98.89C64.26 98.34 65.2 97.45 65.85 96.63C66.51 95.81 66.87 95.05 67.22 93.97C67.56 92.88 67.67 91.41 67.92 90.13C68.17 88.85 68.33 87.36 68.74 86.3C69.15 85.23 69.47 84.33 70.38 83.74C71.28 83.16 72.78 82.94 74.16 82.78C75.54 82.61 77.25 82.85 78.63 82.75C80.02 82.64 81.4 82.52 82.47 82.15C83.53 81.77 84.28 81.2 85.02 80.5C85.77 79.79 86.5 78.97 86.94 77.91C87.38 76.85 87.77 75.31 87.67 74.16C87.57 73 87.01 71.77 86.36 70.96C85.71 70.15 84.82 69.6 83.75 69.28C82.67 68.95 81.3 69.07 79.91 69.01C78.53 68.94 76.67 69.2 75.44 68.89C74.2 68.58 72.98 68.17 72.5 67.13C72.03 66.09 72.47 64.04 72.59 62.65C72.72 61.27 72.98 59.99 73.26 58.82C73.54 57.65 73.69 56.48 74.28 55.62C74.86 54.77 75.63 54.09 76.78 53.71C77.93 53.33 79.71 53.43 81.19 53.35C82.67 53.28 84.39 53.49 85.66 53.26C86.94 53.04 87.95 52.58 88.86 52.01C89.77 51.45 90.5 50.76 91.12 49.87C91.74 48.98 92.4 47.89 92.56 46.68C92.71 45.47 92.52 43.68 92.05 42.62C91.58 41.55 90.69 40.79 89.73 40.29C88.78 39.79 87.62 39.73 86.3 39.61C84.98 39.5 83.21 39.77 81.83 39.59C80.44 39.42 78.75 39.29 77.99 38.55C77.24 37.82 77.34 36.38 77.33 35.18C77.31 33.97 77.71 32.62 77.91 31.34C78.12 30.06 78.35 28.79 78.57 27.51C78.78 26.23 79 24.95 79.22 23.67C79.43 22.4 79.65 21.12 79.87 19.84C80.09 18.56 80.3 17.28 80.52 16.01C80.74 14.73 80.96 13.45 81.17 12.17C81.39 10.89 81.68 9.62 81.82 8.34C81.97 7.06 82.27 5.62 82.06 4.5C81.85 3.39 81.33 2.38 80.55 1.64C79.77 0.9 78.42 0.28 77.36 0.07C76.29 -0.15 75.18 0.03 74.16 0.34C73.14 0.65 72.08 1.25 71.25 1.95C70.42 2.64 69.67 3.54 69.16 4.5C68.65 5.46 68.46 6.53 68.19 7.7C67.93 8.87 67.76 10.25 67.54 11.53C67.33 12.81 67.11 14.09 66.89 15.37C66.67 16.64 66.46 17.92 66.24 19.2C66.02 20.48 65.8 21.76 65.59 23.03C65.37 24.31 65.15 25.59 64.94 26.87C64.72 28.15 64.51 29.42 64.28 30.7C64.06 31.98 63.91 33.37 63.6 34.54C63.29 35.71 63.11 36.92 62.42 37.73C61.73 38.54 60.7 39.1 59.46 39.41C58.23 39.73 56.48 39.58 54.99 39.61C53.5 39.65 51.91 39.71 50.52 39.61C49.13 39.51 47.52 39.64 46.66 39.01C45.8 38.38 45.47 36.99 45.33 35.82C45.2 34.64 45.66 33.26 45.85 31.98C46.05 30.7 46.52 29.42 46.49 28.15C46.46 26.87 46.16 25.28 45.66 24.31C45.16 23.35 44.42 22.77 43.49 22.35C42.56 21.92 41.26 21.64 40.09 21.76C38.91 21.87 37.42 22.5 36.47 23.03C35.51 23.57 34.97 24.1 34.35 24.95C33.74 25.8 33.15 26.98 32.78 28.15C32.41 29.32 32.35 30.71 32.12 31.98C31.88 33.25 31.71 34.71 31.35 35.78C30.98 36.84 30.77 37.74 29.91 38.37C29.06 39 27.59 39.35 26.23 39.56C24.87 39.77 23.15 39.53 21.76 39.61C20.38 39.7 19 39.73 17.93 40.06C16.85 40.38 16.09 40.89 15.31 41.57C14.52 42.24 13.72 43.06 13.22 44.12C12.72 45.19 12.27 46.78 12.31 47.96C12.35 49.13 12.8 50.32 13.45 51.18C14.1 52.03 15.04 52.71 16.21 53.07C17.39 53.43 19.03 53.28 20.48 53.35C21.94 53.43 23.78 53.2 24.96 53.53C26.13 53.85 27.09 54.39 27.51 55.3C27.94 56.21 27.62 57.75 27.51 59C27.41 60.25 27.15 61.55 26.87 62.8C26.59 64.05 26.38 65.54 25.84 66.49C25.31 67.44 24.78 68.08 23.68 68.5C22.57 68.92 20.7 68.92 19.2 69.01C17.71 69.1 16.01 68.86 14.73 69.04C13.45 69.23 12.48 69.57 11.54 70.1C10.59 70.63 9.71 71.46 9.06 72.24C8.42 73.02 7.9 73.63 7.67 74.8C7.44 75.96 7.38 78.07 7.7 79.22C8.03 80.37 8.77 81.1 9.62 81.69C10.47 82.27 11.54 82.56 12.81 82.74C14.09 82.92 15.9 82.67 17.29 82.75C18.67 82.83 20.22 82.65 21.12 83.24C22.03 83.83 22.53 85.15 22.71 86.3C22.9 87.45 22.41 88.85 22.23 90.13C22.05 91.41 21.6 92.78 21.63 93.97C21.66 95.15 21.85 96.33 22.4 97.26C22.95 98.18 24.42 99.09 24.96 99.51C25.49 99.92 24.85 99.71 25.59 99.74ZM41.67,68.41C41.14 67.79 40.46 66.45 40.33 65.21C40.21 63.97 40.72 62.22 40.93 60.94C41.14 59.66 41.18 58.64 41.59 57.54C42.01 56.44 42.58 55.03 43.43 54.35C44.27 53.66 45.39 53.58 46.68 53.41C47.97 53.25 49.66 53.36 51.16 53.35C52.65 53.35 54.34 53.23 55.63 53.4C56.92 53.56 58.23 53.55 58.89 54.35C59.55 55.14 59.56 56.9 59.57 58.18C59.58 59.46 59.19 60.79 58.96 62.02C58.73 63.24 58.63 64.5 58.19 65.53C57.74 66.56 57.23 67.63 56.27 68.2C55.31 68.78 53.82 68.86 52.43 68.99C51.05 69.13 49.45 69.02 47.96 69.01C46.47 68.99 44.54 68.99 43.49 68.89C42.44 68.79 42.2 69.02 41.67 68.41Z';
export function Logo() {
  return <span className="logo"><svg viewBox="0 0 100 100" aria-hidden="true"><path fill="var(--hot)" fillRule="evenodd" d={MARK}/></svg>FYPSurge</span>;
}

const PATHS = {
  search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20 20l-4-4', close: 'M6 6l12 12M18 6 6 18',
  on: 'M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13', off: 'M11 5 6 9H3v6h3l5 4zM16 9.5l5 5M21 9.5l-5 5',
  pause: 'M9 5v14M15 5v14', play: 'M7 5v14l11-7z', up: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  next: 'm9 6 6 6-6 6', out: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5', coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4', theme: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 4v16M12 8h6.5M12 12h8M12 16h6.5',
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

/** Bars with a bright rounded tip and a fading tail. Bars in the `lit` range stand out; the rest are dimmed. */
export function drawComet(cv: HTMLCanvasElement, v: number[], { lit = [v.length - 6, v.length], hot = false, hover = -1, grow = 1 } = {}) {
  const { c, w, h } = fit(cv); if (!w) return;
  const css = getComputedStyle(cv), ink = css.getPropertyValue('--ink-rgb'), accent = css.getPropertyValue('--hot-rgb');
  const s = w / v.length, b = Math.max(2, s * 0.64), top = Math.max(...v, 1);
  c.lineCap = 'round'; c.lineWidth = b;
  v.forEach((n, i) => {
    const p = Math.max(0, Math.min(1, grow * 1.8 - i / v.length * 0.8)); if (!p) return;
    const x = s * i + s / 2, y = b / 2 + 1 + (1 - n / top * p) * (h - b - 2), on = i >= lit[0] && i < lit[1], rgb = on && hot ? accent : ink, a = on || i === hover ? 1 : 0.34;
    const g = c.createLinearGradient(0, y - b / 2, 0, h);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(Math.min(0.5, b / (h - y + b)), `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},${on ? 0.1 : 0.03})`);
    c.strokeStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x, h - b / 2); c.stroke();
  });
}

export function Comet({ values, hot, hover = -1, label, onHover }: { values: number[]; hot: boolean; hover?: number; label: string; onHover?: (i: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, draw = () => drawComet(cv, values, { hot, hover });
    draw(); const ro = new ResizeObserver(draw); ro.observe(cv); addEventListener('themechange', draw);
    return () => { ro.disconnect(); removeEventListener('themechange', draw); };
  }, [values, hot, hover]);
  return <canvas ref={ref} className="comet" role="img" aria-label={label}
    onPointerMove={onHover && (e => onHover(Math.max(0, Math.min(values.length - 1, Math.floor(e.nativeEvent.offsetX / e.currentTarget.clientWidth * values.length)))))}
    onPointerLeave={onHover && (() => onHover(-1))} />;
}

type ClipProps = { clip: Clip; play?: boolean; className?: string };

/** Someone's TikTok: its cover, which moves on hover. The card links to the post; the video file is never loaded or copied. */
function TikTok({ clip }: ClipProps) {
  const [on, setOn] = useState(false);
  return <div className="clip" aria-hidden="true" onPointerEnter={() => setOn(!calm())} onPointerLeave={() => setOn(false)}>
    {[clip.poster, on && clip.moving].map(src => src && <img key={src} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }} />)}</div>;
}
export const ClipVideo = (p: ClipProps) => p.clip.id ? <TikTok {...p} /> : <Loop {...p} />;

/** A muted loop that only loads and plays while it is near the screen. */
function Loop({ clip, play = true, className = '' }: ClipProps) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current!; if (!clip.src || !play || calm()) { v.pause(); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (!v.src) v.src = clip.src!; v.play().catch(() => {}); } else v.pause();
    }, { rootMargin: '120px' });
    io.observe(v); return () => io.disconnect();
  }, [clip.src, play]);
  return <video ref={ref} className={`clip ${className}`} muted loop playsInline preload="none" poster={clip.poster} aria-hidden="true" style={{ objectPosition: `${clip.focus}% 50%` }} />;
}
