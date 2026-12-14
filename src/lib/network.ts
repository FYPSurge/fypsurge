/** Which Solana network Vamp launches on: devnet unless VAMP_NETWORK=mainnet. Its own file so the feed can read it without loading the Pump.fun SDK. */
export const NETWORK = process.env.VAMP_NETWORK === 'mainnet' ? 'mainnet' : 'devnet';
