// Vamp: builds the unsigned "create coin" transaction. Non-custodial: the server never sees a private key.
// The coin's own keypair is made in the browser; only its public address arrives here.
import { clusterApiUrl, Connection, PublicKey, TransactionMessage, VersionedTransaction, LAMPORTS_PER_SOL } from '@solana/web3.js';
import BN from 'bn.js';
import { getBuyTokenAmountFromSolAmount, OnlinePumpSdk, PUMP_PROGRAM_ID, PUMP_SDK } from '@pump-fun/pump-sdk';

import { NETWORK } from './network.ts';
export { NETWORK };
export const PLATFORM_FEE_SOL = 0; // shown to the user before signing; change it here and only here
const SOL = new PublicKey('So11111111111111111111111111111111111111112');
const MAX_IMAGE = 4 * 1024 * 1024;
export const MAX_BODY = MAX_IMAGE + 64 * 1024;
const DEVNET_URI = 'https://example.com/fypsurge-devnet-placeholder.json'; // devnet only, when there is no Pinata key

export type Vamp = { name: string; ticker: string; description: string; twitter: string; telegram: string; website: string;
  devBuyLamports: bigint; user: PublicKey; mint: PublicKey; image: { bytes: Uint8Array; type: string } };

/** Which image this really is, from its first bytes, never from the name or the type the browser claims. */
export function sniff(b: Uint8Array): string | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return null;
}

const key = (s: string) => { try { const k = new PublicKey(s); return k.toBase58() === s ? k : null; } catch { return null; } };
const link = (s: string) => { if (!s) return ''; try { const u = new URL(s); return u.protocol === 'https:' && s.length <= 200 ? u.href : null; } catch { return null; } };

/** Every field checked here; anything the browser sends is untrusted. */
export async function parseVamp(f: FormData): Promise<{ ok: true; v: Vamp } | { ok: false; error: string }> {
  const str = (k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
  const name = str('name'), ticker = str('ticker'), description = str('description'), buy = str('devBuy');
  if (!name || Buffer.byteLength(name) > 32 || /[\u0000-\u001f]/.test(name)) return { ok: false, error: 'The name must be 1 to 32 letters. An emoji counts as 4 or more, an accented letter as 2.' }; // Pump.fun counts bytes
  if (!/^[A-Z0-9]{1,10}$/.test(ticker)) return { ok: false, error: 'The ticker must be 1 to 10 capital letters or digits.' };
  if ([...description].length > 280) return { ok: false, error: 'The description can be at most 280 characters.' };
  const twitter = link(str('twitter')), telegram = link(str('telegram')), website = link(str('website'));
  if (twitter === null || telegram === null || website === null) return { ok: false, error: 'Links must be full https:// addresses.' };
  if (!/^\d{1,2}(\.\d{1,9})?$/.test(buy)) return { ok: false, error: 'Dev buy must be a number of SOL, like 0 or 1.5.' };
  const [whole, frac = ''] = buy.split('.'), devBuyLamports = BigInt(whole) * 1_000_000_000n + BigInt(frac.padEnd(9, '0'));
  if (devBuyLamports > 85n * 1_000_000_000n) return { ok: false, error: 'Dev buy must be between 0 and 85 SOL.' };
  const user = key(str('user')), mint = key(str('mint'));
  if (!user || !mint || user.equals(mint)) return { ok: false, error: 'Wallet or coin address is not valid.' };
  const file = f.get('image');
  if (!(file instanceof Blob) || !file.size) return { ok: false, error: 'The coin needs an image.' };
  if (file.size > MAX_IMAGE) return { ok: false, error: 'The image can be at most 4 MB.' };
  const bytes = new Uint8Array(await file.arrayBuffer()), type = sniff(bytes);
  if (!type) return { ok: false, error: 'The image must be PNG, JPEG, GIF or WebP.' };
  return { ok: true, v: { name, ticker, description, twitter, telegram, website, devBuyLamports, user, mint, image: { bytes, type } } };
}

// ponytail: in-memory, per server process; use a shared store (Redis, Postgres) once there is more than one server.
const hits = new Map<string, { n: number; reset: number }>();
export function limited(ip: string, max: number, windowMs = 60_000, now = Date.now()) {
  if (hits.size > 10_000) for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.reset < now) { hits.set(ip, { n: 1, reset: now + windowMs }); return false; }
  return ++h.n > max;
}
// ponytail: trusts the first X-Forwarded-For entry, which is only safe behind a proxy that sets it (Vercel, nginx, Cloudflare).
export const ipOf = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || 'local';

/** Reads at most `max` bytes of the body, so a huge upload is refused before it fills memory. */
export async function readCapped(req: Request, max: number): Promise<FormData | null> {
  const r = req.body?.getReader(); if (!r) return null;
  const parts: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await r.read(); if (done) break;
    if ((size += value.length) > max) { r.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  return new Response(new Blob(parts as BlobPart[]), { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData();
}

async function pin(jwt: string, file: Blob, name: string, gateway = 'https://ipfs.io') {
  const f = new FormData(); f.append('network', 'public'); f.append('file', file, name);
  const r = await fetch('https://uploads.pinata.cloud/v3/files', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: f, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Pinata upload failed (${r.status})`);
  const cid = (await r.json())?.data?.cid;
  if (typeof cid !== 'string') throw new Error('Pinata gave no address');
  return `${gateway}/ipfs/${cid}`;
}

/** Stores the image and the coin details on IPFS. On devnet without a key, a placeholder address. */
export async function metadataUri(v: Vamp) {
  const jwt = process.env.PINATA_JWT?.trim();
  if (!jwt) { if (NETWORK === 'devnet') return DEVNET_URI; throw new Error('PINATA_JWT is not set'); }
  const image = await pin(jwt, new Blob([v.image.bytes as BlobPart], { type: v.image.type }), `${v.ticker}.${v.image.type.split('/')[1]}`, process.env.PINATA_GATEWAY || undefined);
  const meta = { name: v.name, symbol: v.ticker, description: v.description, image, showName: true,
    ...(v.twitter && { twitter: v.twitter }), ...(v.telegram && { telegram: v.telegram }), ...(v.website && { website: v.website }) };
  // This address goes into the transaction. With a dev buy and a full-length name that is 1,230 of Solana's 1,232 bytes, so no longer gateway fits. The image's address is inside the file, so it can be any length.
  return pin(jwt, new Blob([JSON.stringify(meta)], { type: 'application/json' }), 'metadata.json');
}

export const connection = () => new Connection(process.env.SOLANA_RPC || clusterApiUrl(NETWORK === 'mainnet' ? 'mainnet-beta' : 'devnet'), 'confirmed');

/** Builds the transaction, runs it on the network without sending it, and returns what it will cost the wallet. */
export async function buildVamp(v: Vamp, uri: string, conn = connection()) {
  const sdk = new OnlinePumpSdk(conn), { user, mint } = v, base = { mint, name: v.name, symbol: v.ticker, uri, creator: user, user, mayhemMode: false };
  let instructions;
  if (v.devBuyLamports === 0n) instructions = [await PUMP_SDK.createV2Instruction(base)];
  else {
    const [global, feeConfig] = await Promise.all([sdk.fetchGlobal(), sdk.fetchFeeConfig()]), solAmount = new BN(v.devBuyLamports.toString());
    const amount = getBuyTokenAmountFromSolAmount({ global, feeConfig, mintSupply: null, bondingCurve: null, amount: solAmount, quoteMint: SOL });
    instructions = await PUMP_SDK.createV2AndBuyInstructions({ ...base, global, amount, solAmount });
  }
  // ponytail: no priority fee; add ComputeBudgetProgram.setComputeUnitPrice if mainnet launches land slowly.
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const message = new TransactionMessage({ payerKey: user, recentBlockhash: blockhash, instructions }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  const [before, sim, fee] = await Promise.all([
    conn.getBalance(user, 'confirmed'),
    conn.simulateTransaction(tx, { sigVerify: false, commitment: 'confirmed', accounts: { encoding: 'base64', addresses: [user.toBase58()] } }),
    conn.getFeeForMessage(message, 'confirmed'),
  ]);
  if (sim.value.err) return { ok: false as const, error: simError(sim.value.err, sim.value.logs ?? [], before), logs: (sim.value.logs ?? []).slice(-8) };
  const after = sim.value.accounts?.[0]?.lamports, networkFee = fee.value ?? 0;
  if (after == null) throw new Error('Simulation returned no balance');
  const cost = before - after; // everything that leaves the wallet: dev buy, account rent, network fee
  return { ok: true as const, tx: Buffer.from(tx.serialize()).toString('base64'), lastValidBlockHeight, network: NETWORK, uri, mint: mint.toBase58(), units: sim.value.unitsConsumed ?? null,
    devBuySol: Number(v.devBuyLamports) / LAMPORTS_PER_SOL, platformFeeSol: PLATFORM_FEE_SOL, networkFeeSol: networkFee / LAMPORTS_PER_SOL,
    costLamports: cost, costSol: cost / LAMPORTS_PER_SOL };
}

function simError(err: unknown, logs: string[], balance: number) {
  const text = JSON.stringify(err) + logs.join('\n');
  if (balance === 0 || /insufficient (lamports|funds)/i.test(text) || text.includes('AccountNotFound')) return `Not enough SOL in this wallet${NETWORK === 'devnet' ? ' on devnet' : ''}.`;
  if (/already in use/i.test(text)) return 'That coin address is taken. Try again.';
  return 'The network rejected this launch in a test run. Nothing was sent.';
}

/** A signed launch from the browser: fully signed, and a Pump.fun create, so this server is never a relay for anything else. */
export function checkSigned(b64: unknown): { ok: true; tx: VersionedTransaction; mint: string } | { ok: false; error: string } {
  if (typeof b64 !== 'string' || b64.length > 2000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { ok: false, error: 'That is not a signed launch.' };
  let tx: VersionedTransaction;
  try { tx = VersionedTransaction.deserialize(Buffer.from(b64, 'base64')); } catch { return { ok: false, error: 'That is not a signed launch.' }; }
  const m = tx.message, keys = m.staticAccountKeys;
  if (m.header.numRequiredSignatures !== 2 || tx.signatures.length !== 2 || tx.signatures.some(s => s.every(b => b === 0))) return { ok: false, error: 'The launch needs both signatures: your wallet and the coin.' };
  if (!m.compiledInstructions.some(ix => keys[ix.programIdIndex]?.equals(PUMP_PROGRAM_ID))) return { ok: false, error: 'That is not a coin launch.' };
  return { ok: true, tx, mint: keys[1].toBase58() }; // signers come first: the wallet pays, the coin is the second signer
}

export const links = (mint: string, signature: string) => NETWORK === 'mainnet'
  ? { coin: `https://pump.fun/coin/${mint}`, explorer: `https://solscan.io/tx/${signature}` }
  : { coin: `https://solscan.io/token/${mint}?cluster=devnet`, explorer: `https://solscan.io/tx/${signature}?cluster=devnet` };

/** Sends the signed launch and waits until the network confirms it (or its blockhash runs out, about a minute). */
export async function sendVamp(tx: VersionedTransaction, mint: string, lastValidBlockHeight: number, conn = connection()) {
  let signature: string;
  try { signature = await conn.sendRawTransaction(tx.serialize(), { preflightCommitment: 'confirmed', maxRetries: 5 }); }
  catch (e) { return { ok: false as const, error: sendError(String((e as Error)?.message) + ((e as { logs?: string[] }).logs ?? []).join('\n')) }; }
  // ponytail: waits in the request (up to ~90 s); on hosts that cut requests short (Vercel's default 10 s), return the signature and poll instead.
  const r = await conn.confirmTransaction({ signature, blockhash: tx.message.recentBlockhash, lastValidBlockHeight }, 'confirmed').catch((e: Error) => ({ value: { err: e.message } }));
  if (r.value.err) {
    const expired = /block height exceeded|expired/i.test(String(r.value.err));
    return { ok: false as const, error: expired ? 'The network did not take the launch in time. Nothing was created; try again.' : 'The network rejected the launch. Check the link for details.', ...links(mint, signature) };
  }
  return { ok: true as const, signature, mint, network: NETWORK, ...links(mint, signature) };
}

function sendError(text: string) {
  if (/insufficient (lamports|funds)|AccountNotFound|no record of a prior credit/i.test(text)) return `Not enough SOL in this wallet${NETWORK === 'devnet' ? ' on devnet' : ''}. Nothing was sent.`;
  if (/blockhash not found|expired/i.test(text)) return 'The launch took too long to sign. Nothing was sent; try again.';
  if (/already in use|already been processed/i.test(text)) return 'This launch was already sent.';
  if (/signature verification|invalid signature/i.test(text)) return 'A signature did not check out. Nothing was sent.';
  return 'The network refused the launch in its test run. Nothing was sent.';
}
