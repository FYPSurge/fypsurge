<p align="center">
  <img src="docs/banner.webp" alt="FYPSurge: be early to every hashtag" width="100%">
</p>

<h3 align="center">See TikTok hashtags take off while they're still small.<br>Launch the coin from your own wallet.</h3>

<p align="center">
  <a href="#the-feed">The feed</a> &nbsp;·&nbsp;
  <a href="#the-surge-score">Surge Score</a> &nbsp;·&nbsp;
  <a href="#launching-a-coin">Launching a coin</a> &nbsp;·&nbsp;
  <a href="#run-it">Run it</a>
</p>

<br>

## The feed

<img src="docs/feed.webp" alt="The live feed: each hashtag with its top videos, Surge Score, growth chart and a Create coin button" width="100%">

<p align="center"><sub>Shown with demo data</sub></p>

FYPSurge searches fresh TikTok posts and keeps only hashtags created in the last 30 days. Each one shows its top videos, how fast it's growing, and whether a coin for it is already out on Solana.

## The Surge Score

<img src="docs/score.svg" alt="Surge Score from 0 to 100. Under 60 is Watching, 60 Heating, 80 Surging, 95 and up Exploding" width="100%">

Every hashtag gets a score from 0 to 100, built from four things:

- **Speed:** how quickly new posts are doubling over 15 minutes, 1 hour and 6 hours
- **Acceleration:** whether that is picking up
- **Freshness:** how young the hashtag is
- **Breadth:** how many different people are posting, not just how many posts there are

Very large hashtags lose points, because the early part is over.

## Launching a coin

<img src="docs/launch.webp" alt="The launch panel with name, ticker, image and dev buy filled in from the hashtag" width="400" align="right">

**1. Pick a hashtag.** The name, ticker and image fill themselves in. Change anything you like.

**2. Review it.** You see the network, the dev wallet, the dev buy, every fee and the total.

**3. Sign it.** Your wallet signs and the coin goes live on Pump.fun.

#### Your wallet, your keys

- FYPSurge never asks for a private key or seed phrase
- The coin's own key is made in your browser and stays there
- The server only passes on launches you have already signed
- No platform fee

<br clear="both">

## Run it

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. It starts with demo data, so you don't need any keys.

<details>
<summary><b>Use real TikTok data</b></summary>
<br>

Copy `.env.example` to `.env.local`, add your [EnsembleData](https://ensembledata.com) key as `ENSEMBLE_TOKEN`, set `ENSEMBLE_UNITS` to your plan's daily units, and restart. [How the data works](docs/tiktok-data.md)

</details>

<details>
<summary><b>Find your way around the code</b></summary>
<br>

| Part | Where |
|---|---|
| Surge Score | [`src/lib/score.ts`](src/lib/score.ts) |
| Finding hashtags | [`src/lib/ensemble.ts`](src/lib/ensemble.ts) |
| Live feed | [`src/lib/engine.ts`](src/lib/engine.ts) |
| Building a launch | [`src/lib/vamp.ts`](src/lib/vamp.ts) |
| Review and signing | [`src/components/Ticket.tsx`](src/components/Ticket.tsx) |

Checks: `npm test`, `npm run typecheck`, `npm run build`

</details>

<details>
<summary><b>Put it online</b></summary>
<br>

It needs one always-on Node server. [`render.yaml`](render.yaml) sets it up on Render. Set `DATABASE_URL` to use Postgres instead of the embedded database.

</details>

<br>

<p align="center">In testing on Solana devnet. Not affiliated with TikTok or Pump.fun.</p>
