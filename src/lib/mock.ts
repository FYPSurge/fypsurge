import type { Coin, Sample, TrendSource } from './types.ts';

/** Invented hashtags, creators and coins over stock clips from Mixkit. One poll (2s) stands in for one minute. */
type Seed = [tag: string, clips: [id: number, focus: number][], perMin: number, doublings: number, age: number, breadth: number, older: number, coins: [string, string, string, string, string, number][]];
const SEED: Seed[] = [
  ['robotwedding', [[49042, 50], [21921, 50], [20961, 50]], 46, 6.2, 170, 0.97, 0, []],
  ['sunglassescat', [[49058, 46], [9949, 50], [1778, 42]], 88, 2.9, 340, 0.88, 900, [['Sunglasses Cat', 'SHADES', '22m', '$48.2K', '$14.1K', 49058], ['cool cat', 'COOLCAT', '211d', '$6.1K', '$4.4K', 9949]]],
  ['moonlanding', [[45204, 70], [44885, 6], [44920, 42]], 61, 2.5, 280, 0.9, 400, []],
  ['nightshiftfrog', [[11257, 60], [1466, 64], [11162, 50]], 120, 1.9, 610, 0.84, 5200, [['Night Shift Frog', 'SHIFT', '3h', '$212K', '$38.0K', 11257], ['frog', 'FROGGO', '2h', '$17.9K', '$9.2K', 1466], ['Overtime', 'OT', '51m', '$5.4K', '$4.0K', 11162]]],
  ['orangecatlogic', [[32469, 64], [22732, 40], [33152, 50]], 39, 2.1, 150, 0.91, 0, [['orange cat logic', 'ONECELL', '9m', '$7.3K', '$5.0K', 22732]]],
  ['redroomwalk', [[51757, 48], [33906, 35], [46893, 56]], 33, 2.7, 120, 0.86, 0, []],
  ['triplestack', [[14010, 50], [47191, 55], [47159, 45]], 74, 1.2, 900, 0.8, 18000, [['Triple Stack', 'STACK', '8h', '$31.5K', '$11.7K', 14010]]],
  ['monkeylunchbreak', [[10996, 56], [46211, 50], [11033, 42]], 140, 0.9, 1500, 0.78, 61000, [['Lunch Break', 'LUNCH', '1d', '$96.0K', '$21.3K', 10996], ['monke', 'MONKE', '14h', '$5.2K', '$4.1K', 46211]]],
  ['goatstare', [[48324, 28], [32712, 32], [26390, 2]], 58, 1.5, 480, 0.87, 2600, []],
  ['birdgossip', [[11007, 50]], 24, 1.7, 260, 0.9, 0, []],
  ['pugcommute', [[45843, 38], [45868, 36], [1210, 26]], 210, 0.5, 4300, 0.7, 510000, [['Pug Commute', 'PUG', '3d', '$1.4M', '$160K', 45843], ['late pug', 'LATE', '2d', '$11.0K', '$6.6K', 45868]]],
  ['kickflipdad', [[34389, 40], [34382, 52], [1529, 48]], 52, 0.7, 1100, 0.82, 24000, [['Kickflip Dad', 'DAD', '11h', '$8.8K', '$5.9K', 34389]]],
];
const WHO = ['mossy.lou', 'benchpressben', 'notyourjan', 'tofu.dept', 'kiki_after9', 'westonwaffles', 'lowbatterylena', 'grumbo', 'ottoparts'];
const MIN = 60_000;
const jpg = (id: number) => `https://assets.mixkit.co/videos/${id}/${id}-thumb-360-0.jpg`;
const mp4 = (id: number) => `https://assets.mixkit.co/videos/${id}/${id}-720.mp4`;

export function mockSource(): TrendSource {
  let clock = Date.now(), ticks = 0;
  const tags = SEED.map(([tag, clips, perMin, base, age, breadth, older, coins], id) => ({
    tag, base, age, breadth, perMin, g: base, boost: 0, videos: older,
    clips: clips.map(([c, focus], i) => ({ src: mp4(c), poster: jpg(c), focus, by: WHO[(id * 2 + i * 3) % 9], views: perMin * (9 - i * 2.6) * 3100 })),
    coins: coins.map(([name, ticker, a, mcap, liq, img]): Coin => ({ name, ticker, age: a, mcap, liq, image: jpg(img) })),
    past: (ago: number) => ago > age ? 0 : perMin * (0.8 * 2 ** (-ago * base / 60)
      + 0.17 * (1 + 0.75 * Math.sin(ago / 23 + id * 2) * Math.sin(ago / 61 + id)) * Math.min(1, (age - ago) / 50)) * (0.85 + Math.random() * 0.3),
  }));
  const read = (t: typeof tags[number], at: number): Sample => ({
    tag: t.tag, at, videos: Math.round(t.videos), creators: Math.round(t.videos * t.breadth), views: Math.round(t.videos * 2100),
    likes: Math.round(t.videos * 190), shares: Math.round(t.videos * 24), comments: Math.round(t.videos * 11), clips: t.clips, coins: t.coins,
  });

  return {
    demo: true,
    everyMs: 2000,
    async history() {
      const out: Sample[] = [];
      for (let ago = 720; ago >= 0; ago--) for (const t of tags) {
        t.videos += t.past(ago);
        if (ago % 5 === 0 && ago <= t.age) out.push(read(t, clock - ago * MIN));
      }
      return out;
    },
    async poll() {
      clock += MIN;
      if (++ticks % 4 === 0) { // something catches on
        const calm = tags.filter(t => !t.boost).sort((a, b) => a.perMin - b.perMin).slice(0, 5);
        const t = calm[Math.floor(Math.random() * calm.length)];
        if (t) t.boost = 34;
      }
      for (const t of tags) {
        if (t.boost) t.boost--;
        t.g += ((t.boost ? 9 : t.base * (1 - t.perMin / 260)) - t.g) * 0.12;
        const cooling = t.boost ? 0 : Math.max(0, t.perMin - 60) / 2600;
        t.perMin = Math.max(1, Math.min(1500, t.perMin * 2 ** (t.g / 60 - cooling) * (0.94 + Math.random() * 0.12)));
        t.videos += t.perMin;
        for (const c of t.clips) c.views += Math.round(t.perMin * 40 * Math.random());
      }
      return tags.map(t => read(t, clock));
    },
  };
}
