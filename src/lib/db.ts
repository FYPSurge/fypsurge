import type { Clip, Point, Sample } from './types.ts';

type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

const SCHEMA = `
create table if not exists trends (
  tag text primary key,
  first_seen timestamptz not null
);
alter table trends add column if not exists clips jsonb;
create table if not exists snapshots (
  tag text not null references trends(tag) on delete cascade,
  at timestamptz not null,
  videos bigint not null, creators bigint not null, views bigint not null,
  likes bigint not null, shares bigint not null, comments bigint not null,
  primary key (tag, at)
);
create index if not exists snapshots_at on snapshots (at);
create table if not exists launches (
  signature text primary key,
  mint text not null,
  network text not null,
  at timestamptz not null default now()
);`;

/** Real Postgres for real data when DATABASE_URL is set, otherwise the same SQL on an embedded one. */
export async function openDb(demo: boolean) {
  let query: Query;
  if (process.env.DATABASE_URL && !demo) { // invented hashtags never mix with real ones
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    query = (sql, params) => pool.query(sql, params);
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite(demo ? 'memory://' : './data'); // demo time runs fast, so it is not kept
    query = (sql, params) => lite.query(sql, params);
  }
  for (const statement of SCHEMA.split(';')) if (statement.trim()) await query(statement);

  return {
    async save(samples: Sample[]) {
      if (!samples.length) return;
      const rows = JSON.stringify(samples.map(({ coins, at, born, ...s }) => ({ ...s, at: new Date(at).toISOString(), born: new Date(born ?? at).toISOString() })));
      await query(`insert into trends (tag, first_seen, clips) select tag, min(born), (array_agg(clips order by at desc))[1] from jsonb_to_recordset($1::jsonb) as r(tag text, at timestamptz, born timestamptz, clips jsonb)
        group by tag on conflict (tag) do update set clips = excluded.clips, first_seen = least(trends.first_seen, excluded.first_seen)`, [rows]);
      await query(`insert into snapshots (tag, at, videos, creators, views, likes, shares, comments)
        select * from jsonb_to_recordset($1::jsonb) as r(tag text, at timestamptz, videos bigint, creators bigint, views bigint, likes bigint, shares bigint, comments bigint)
        on conflict do nothing`, [rows]);
    },
    /** Readings from the last two days, so a restart does not reset the scores and a day without lookups still shows the last ones. */
    async recent() {
      const { rows } = await query(`select t.tag, t.first_seen, t.clips, json_agg(json_build_object('at', extract(epoch from s.at) * 1000, 'videos', s.videos, 'creators', s.creators, 'views', s.views) order by s.at) points
        from trends t join snapshots s using (tag) where s.at > now() - interval '48 hours' group by t.tag`);
      return rows.map(r => ({ tag: r.tag as string, firstSeen: +new Date(r.first_seen), clips: (r.clips ?? []) as Clip[], points: r.points as Point[] }));
    },
    /** One row per confirmed launch; sending the same one twice counts once. Returns whether it was new. */
    async addLaunch(signature: string, mint: string, network: string) {
      const { rows } = await query(`insert into launches (signature, mint, network) values ($1, $2, $3) on conflict do nothing returning signature`, [signature, mint, network]);
      return rows.length > 0;
    },
    async launches(network: string) { const { rows } = await query(`select count(*)::int n from launches where network = $1`, [network]); return rows[0].n as number; },
    async prune(before: number) { await query(`delete from snapshots where at < $1`, [new Date(before).toISOString()]); },
  };
}
