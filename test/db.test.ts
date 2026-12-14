import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/lib/db.ts';

test('a restart keeps the total views of a hashtag', async () => {
  const db = await openDb(true);
  await db.save([{ tag: 'onevideo', at: Date.now(), videos: 1, creators: 1, views: 1_164_749, likes: 0, shares: 0, comments: 0, clips: [] }]);
  assert.equal((await db.recent())[0].points[0].views, 1_164_749);
});

test('launches count once each, per network', async () => {
  const db = await openDb(true); // in memory
  assert.equal(await db.launches('devnet'), 0);
  assert.equal(await db.addLaunch('sig1', 'mint1', 'devnet'), true);
  assert.equal(await db.addLaunch('sig1', 'mint1', 'devnet'), false, 'the same launch sent twice');
  await db.addLaunch('sig2', 'mint2', 'mainnet');
  assert.equal(await db.launches('devnet'), 1);
  assert.equal(await db.launches('mainnet'), 1);
});
