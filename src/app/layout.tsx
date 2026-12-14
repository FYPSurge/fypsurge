import type { Metadata, Viewport } from 'next';
import { Geist } from 'next/font/google';
import { WalletProvider } from '../lib/wallet.tsx';
import './globals.css';

const ui = Geist({ subsets: ['latin'], variable: '--ui' });

export const metadata: Metadata = {
  metadataBase: new URL('https://fypsurge.fun'),
  title: 'FYPSurge | Be early to every hashtag',
  description: 'Every hashtag blowing up on TikTok, live. Launch the coin before anyone else does.',
  twitter: { card: 'summary_large_image' }, // the picture is opengraph-image.jpg
};
export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark light' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={ui.variable} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.theme==='light')document.documentElement.classList.add('light')}catch{}" }} /></head>
    <body><WalletProvider>{children}</WalletProvider></body>
  </html>;
}
