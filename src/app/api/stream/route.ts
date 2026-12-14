import { engine } from '../../../lib/engine.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const live = await engine(), enc = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    start(c) {
      const write = (s: string) => { try { c.enqueue(enc.encode(s)); } catch { stop(); } };
      const off = live.listen(f => write(`data: ${f}\n\n`));
      const beat = setInterval(() => write(': still here\n\n'), 20_000); // keeps proxies from closing a quiet stream
      stop = () => { off(); clearInterval(beat); };
      req.signal.addEventListener('abort', () => { stop(); try { c.close(); } catch {} });
      write(`data: ${live.latest()}\n\n`);
    },
    cancel() { stop(); },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' } });
}
