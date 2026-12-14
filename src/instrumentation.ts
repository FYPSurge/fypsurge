// Start polling with the server, so history builds up even when nobody is watching.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await (await import('./lib/engine.ts')).engine();
}
