/** `src` is a licensed video file (demo). `id` is a TikTok post: we show its cover (`moving` is TikTok's own short preview of it) and link to it. */
export type Clip = { src?: string; id?: string; poster: string; moving?: string; focus: number; by: string; views: number };
export type Coin = { id?: string; name: string; ticker: string; age: string; mcap: string; liq: string; image: string };
export type Point = { at: number; videos: number; creators: number; views?: number };
export type Tier = 0 | 1 | 2 | 3;
export const TIERS = ['Watching', 'Heating', 'Surging', 'Exploding'] as const;

/** One reading of one hashtag. Totals are cumulative, as TikTok reports them. */
export type Sample = Point & {
  tag: string; views: number; likes: number; shares: number; comments: number;
  clips: Clip[]; coins?: Coin[];
  born?: number; // oldest post seen, when known
};

/** A hashtag we already follow, and when it was last read. */
export type Watch = { tag: string; at: number; score: number };

/** Every data provider implements this, so swapping one never touches the rest of the app. */
export interface TrendSource {
  demo: boolean;
  everyMs: number; // read again after every poll, so a source can pace itself
  /** Only poll while somebody has a page open, for plans too small to run all day. */
  onlyWhenOpen?: boolean;
  restUntil?: number; // set while the day's lookups are used up
  /** Optional past readings, oldest first, so scores work from the first minute. */
  history?(): Promise<Sample[]>;
  poll(watching: Watch[]): Promise<Sample[]>;
}

/** What the browser receives for each hashtag. */
export type Trend = {
  tag: string; score: number; tier: Tier; growth: number; perHour: number; videos: number; creators: number; views: number;
  ageMin: number; enteredAt: number; series: number[]; clips: Clip[];
  readAt: number; coins: Coin[] | null; // null: not checked yet
};
/** online: open feed pages right now (one per tab). launched: coins launched through FYPSurge on `network`. */
export type Feed = { demo: boolean; now: number; trends: Trend[]; online: number; launched: number; network: string; restUntil: number }; // restUntil: no lookups left until then, 0 when there are
