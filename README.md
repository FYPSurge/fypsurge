![FYPSurge](docs/banner.png)

# FYPSurge

A live feed of TikTok hashtags that are taking off, each with a button to launch a Pump.fun coin from your own wallet.

> FYPSurge is in testing: coin launches run on Solana's devnet (test SOL) by default. It is not affiliated with TikTok or Pump.fun.

## What it does

- **Finds new hashtags.** It searches fresh TikTok posts and skips hashtags older than 30 days, using the creation date held in each hashtag's id.
- **Scores them.** The Surge Score (0 to 100) weighs how fast posts are doubling over 15 minutes, 1 hour and 6 hours, whether that is speeding up, how young the hashtag is, and how many different people are posting. 60 is Heating, 80 Surging, 95 Exploding.
- **Checks for existing coins** on Solana through DexScreener.
- **Launches a coin.** The server builds an unsigned transaction with Pump.fun's SDK. You see the network, the dev wallet, the dev buy, every fee and the total, then sign in your own wallet.

## Wallet safety

- FYPSurge never asks for, stores or sends a private key or seed phrase.
- The coin's key is made in your browser, and only a fully signed transaction reaches the server.
- The dev buy is shown before you sign. There is no platform fee.

## Run it

```
npm install
npm run dev
```

Open http://localhost:3000. The landing page is `/`, the feed is `/app`.

**Without a key, everything on screen is demo data**: invented hashtags, creators, coins and numbers over stock clips.

**For real TikTok data**, copy `.env.example` to `.env.local`, put your EnsembleData key after `ENSEMBLE_TOKEN=`, set `ENSEMBLE_UNITS` to your plan's daily units, and restart.

Checks: `npm test`, `npm run typecheck`, `npm run build`.

## Where things are

| Part | File |
|---|---|
| Surge Score | `src/lib/score.ts` |
| Finding and reading hashtags | `src/lib/ensemble.ts`, explained in `docs/tiktok-data.md` |
| Polling, storing and streaming the feed | `src/lib/engine.ts` |
| Building and checking a launch | `src/lib/vamp.ts`, `src/app/api/vamp` |
| Review and signing in the browser | `src/components/Ticket.tsx`, `src/lib/wallet.tsx` |
| Accent colour | `--hot`, `--hot-rgb`, `--hot-up` in `src/app/globals.css` |

It needs one always-on Node server, because one process polls, scores and streams to every open page. `render.yaml` sets it up on Render. `DATABASE_URL` switches from the embedded database to Postgres.

Built with Next.js, React, three.js, PGlite/Postgres and `@pump-fun/pump-sdk`. Demo clips are from Mixkit.

## Disclaimer

Meme coins can go to zero. Nothing here is financial advice or a promise of returns. Do your own research.
