# Where the TikTok data comes from

Checked 13 December 2026. Prices change, so confirm on the provider's page before paying.

## How it works now

`src/lib/ensemble.ts` uses EnsembleData. Every poll spends about one unit:

- **A search** (1 unit): 20 posts of the last day for one of our search words, newest and most liked in turn. Hashtags created in the last 30 days become candidates, the ones used by most people first. The creation date is read from the hashtag's id in the search result, so old hashtags cost no lookup.
- **A hashtag lookup** (1 unit for ten pages, about 200 posts): the real video total, plus the exact time each post went up.

While a hashtag has fewer than about 400 videos we are shown at least half of them, so one lookup gives its whole 12-hour curve. Bigger hashtags only give a total, so their growth shows after a second lookup.

The app asks how many units are used (free) and never goes over. On a plan of up to 200 units it only polls while somebody has the site open, every 2.5 minutes. Bigger plans are spread over the whole day. Out of four polls, one is a search, two are new hashtags and one re-checks a hot hashtag. With no new hashtags waiting, it searches again.

| Plan | One poll every | Good for |
|---|---|---|
| Free, 50 units | 2.5 minutes, only while the site is open | About 1 hour 45 minutes of watching a day |
| $100, 1,500 units | about 1 minute | A slow feed |
| $200, 5,000 units | about 17 seconds | Re-checking about 13 hashtags every 15 minutes |

## Launching on the free plan

Every visitor shares the same lookups, so a crowd costs no more than one person. Set `LAUNCH_AT` to 22:15 UTC on launch day: the first 50 units run until about midnight UTC, then 50 new ones take over, for about 3.5 hours live. After that the last results stay up until the next midnight UTC. Do not test with the same key on launch day.

## Still unknown until a key is used

1. Whether the video total moves minute by minute or refreshes now and then.
2. Whether the hashtag page really shows nearly all posts of a small hashtag.
3. Whether a lookup costs the one unit the docs describe.

## Options

| Provider | Price | Good for | Watch out for |
|---|---|---|---|
| [EnsembleData](https://ensembledata.com/pricing) | Free trial: 50 units/day. $100/mo: 1,500 units/day. $200: 5,000. $400: 11,000. $800: 25,000. $1,400: 50,000 | Watching known hashtags often | Cost per call is not on the pricing page. [A competitor](https://apiserpent.com/tiktok-api) puts it near 20 hashtag posts per unit |
| [TikAPI](https://tikapi.io) | $29/mo: 300 requests/day, 5-day trial, card needed. $79: 2,000/day. $189: 10,000/day | Simple per-request pricing | Which plan includes hashtag data is unconfirmed. Prices came from search results, because the pricing page did not load |
| Apify actors, e.g. [Creative Center trends](https://apify.com/kizukidata/tiktok-creative-trends) | Roughly $0.41 to $2.00 per 1,000 results | Finding hashtags nobody on our list has seen yet | Trend lists cover about 7 days, so they are probably late for early calls. Third-party scrapers can break |
| TikTok Research API | n/a | n/a | Commercial use is not allowed |

## How often we could check

To watch 40 hashtags around the clock (our own arithmetic):

| Plan | One check every |
|---|---|
| TikAPI $79 | 29 minutes |
| EnsembleData $200, if one check costs one unit | 11.5 minutes |
| TikAPI $189 | 5.8 minutes |

The score looks at 15-minute growth, so aim for a check every 5 to 10 minutes. Checking fast-moving hashtags often and quiet ones rarely would stretch any plan.

## The hard part

Watching a hashtag is easy. **Finding it first** is not. The likely mix is a broad, cheap source for candidates plus a fast one for the 40 or so that look alive. The trial should test this before anything else.

## Launching coins (step 4)

Built on 13 December with Pump.fun's own SDK instead of PumpPortal, because the Pump.fun program also runs on devnet. See `src/lib/vamp.ts`.

## Other free options (checked 13 December 2026)

- Bright Data advertises about 5,000 hashtag posts a month. EnsembleData's 50 units can return up to about 10,000 posts a day.
- Apify gives $5 of credit a month, about 1,000 posts.
- TikTok's Research API is free but not for commercial use.
- Reading tiktok.com ourselves is against TikTok's terms without written permission.

## Adding another provider

Write one file that implements `TrendSource` (`src/lib/types.ts`) and return it from `pickSource()` in `src/lib/engine.ts`. Keys go in `.env.local`, never in the code.

TikTok videos are linked, never copied. Cards show TikTok's own cover images from TikTok's servers and link to the post.
