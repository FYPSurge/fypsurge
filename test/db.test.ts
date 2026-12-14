import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/lib/db.ts';

test('launches count once each, per network', async () => {
  const db = await openDb(true); // in memory
  assert.equal(await db.launches('devnet'), 0);
  assert.equal(await db.addLaunch('sig1', 'mint1', 'devnet'), true);
  assert.equal(await db.addLaunch('sig1', 'mint1', 'devnet'), false, 'the same launch sent twice');
  await db.addLaunch('sig2', 'mint2', 'mainnet');
  assert.equal(await db.launches('devnet'), 1);
  assert.equal(await db.launches('mainnet'), 1);
});
