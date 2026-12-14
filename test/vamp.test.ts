import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction, type PublicKey } from '@solana/web3.js';
import { PUMP_PROGRAM_ID } from '@pump-fun/pump-sdk';
import { checkSigned, limited, metadataUri, parseVamp, sniff } from '../src/lib/vamp.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function form(over: Record<string, string | Blob> = {}) {
  const f = new FormData(), base: Record<string, string | Blob> = { name: 'Sigma Cat', ticker: 'SIGMA', devBuy: '1.5', description: '',
    user: Keypair.generate().publicKey.toBase58(), mint: Keypair.generate().publicKey.toBase58(), image: new Blob([PNG]) };
  for (const [k, v] of Object.entries({ ...base, ...over })) f.append(k, v);
  return f;
}

test('a good launch parses, dev buy in exact lamports', async () => {
  const r = await parseVamp(form({ devBuy: '0.000000001' }));
  assert.ok(r.ok); assert.equal(r.v.devBuyLamports, 1n); assert.equal(r.v.image.type, 'image/png');
  const z = await parseVamp(form({ devBuy: '85' })); assert.ok(z.ok); assert.equal(z.v.devBuyLamports, 85_000_000_000n);
});

test('bad input is refused', async () => {
  const k = Keypair.generate().publicKey.toBase58();
  for (const over of [{ name: '' }, { name: 'x'.repeat(33) }, { name: '🐸'.repeat(9) }, { ticker: 'sigma' }, { ticker: 'TOOLONGTICKER' }, { devBuy: '85.1' }, { devBuy: '-1' },
    { devBuy: '1e3' }, { devBuy: '0.0000000001' }, { user: 'nope' }, { user: k, mint: k }, { twitter: 'javascript:alert(1)' }, { website: 'http://x.com' },
    { image: new Blob(['<svg/>']) }, { image: new Blob([]) }, { description: 'x'.repeat(281) }] as Record<string, string | Blob>[])
    assert.equal((await parseVamp(form(over))).ok, false, JSON.stringify(Object.keys(over)));
});

test('images are judged by their bytes', () => {
  assert.equal(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniff(new TextEncoder().encode('RIFF\0\0\0\0WEBP')), 'image/webp');
  assert.equal(sniff(new TextEncoder().encode('<svg>')), null);
});

test('the address in the transaction stays short, the picture uses our own gateway', async () => {
  const real = globalThis.fetch, env = { ...process.env }, sent: File[] = [], cid = 'bafkreih' + 'a'.repeat(51);
  process.env.PINATA_JWT = 'x'; process.env.PINATA_GATEWAY = 'https://amethyst-passive-raccoon-123.mypinata.cloud';
  globalThis.fetch = (async (_: string, o: { body: FormData }) => { sent.push(o.body.get('file') as File); return Response.json({ data: { cid } }); }) as unknown as typeof fetch;
  try {
    const r = await parseVamp(form()); assert.ok(r.ok);
    assert.equal(await metadataUri(r.v), `https://ipfs.io/ipfs/${cid}`);
    assert.equal(JSON.parse(await sent[1].text()).image, `https://amethyst-passive-raccoon-123.mypinata.cloud/ipfs/${cid}`);
  } finally { globalThis.fetch = real; process.env = env; }
});

test('rate limit lets 5 through per minute, then resets', () => {
  const ip = `t${Math.random()}`;
  for (let i = 0; i < 5; i++) assert.equal(limited(ip, 5, 60_000, 0), false);
  assert.equal(limited(ip, 5, 60_000, 0), true);
  assert.equal(limited(ip, 5, 60_000, 60_001), false);
});

test('only a fully signed Pump.fun launch gets sent', () => {
  const user = Keypair.generate(), coin = Keypair.generate(), blockhash = Keypair.generate().publicKey.toBase58();
  const tx = (program: PublicKey, sign: Keypair[]) => {
    const ix = program.equals(PUMP_PROGRAM_ID) ? new TransactionInstruction({ programId: program, keys: [{ pubkey: coin.publicKey, isSigner: true, isWritable: true }], data: Buffer.alloc(8) })
      : SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: coin.publicKey, lamports: 1 });
    const t = new VersionedTransaction(new TransactionMessage({ payerKey: user.publicKey, recentBlockhash: blockhash, instructions: [ix, ...(program.equals(PUMP_PROGRAM_ID) ? [] : [new TransactionInstruction({ programId: program, keys: [{ pubkey: coin.publicKey, isSigner: true, isWritable: false }], data: Buffer.alloc(1) })])] }).compileToV0Message());
    t.sign(sign); return Buffer.from(t.serialize()).toString('base64');
  };
  const good = checkSigned(tx(PUMP_PROGRAM_ID, [user, coin]));
  assert.ok(good.ok); assert.equal(good.mint, coin.publicKey.toBase58());
  assert.equal(checkSigned(tx(PUMP_PROGRAM_ID, [user])).ok, false, 'coin signature missing');
  assert.equal(checkSigned(tx(SystemProgram.programId, [user, coin])).ok, false, 'not a launch');
  for (const bad of ['', 'not base64!', 123, 'A'.repeat(3000), Buffer.from('hello').toString('base64')]) assert.equal(checkSigned(bad).ok, false);
});
