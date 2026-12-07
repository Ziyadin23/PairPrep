import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { PistonResponse } from '../src/runs/piston';

type Handler = (
  body: Record<string, unknown>,
) => Promise<PistonResponse | number> | PistonResponse | number;

export const okResponse = (stdout: string): PistonResponse => ({
  language: 'python',
  version: '3.12.0',
  run: { stdout, stderr: '', code: 0, signal: null, status: null, memory: 1, wall_time: 12 },
});

/** A stand-in for Piston that records requests and tracks how many run at once. */
export async function startFakePiston() {
  let handler: Handler = () => okResponse('ok\n');
  let inFlight = 0;
  const state = { maxInFlight: 0, requests: [] as Record<string, unknown>[] };

  const server = http.createServer((req, res) => {
    if (req.url === '/api/v2/runtimes') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('[]');
      return;
    }
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      inFlight++;
      state.maxInFlight = Math.max(state.maxInFlight, inFlight);
      const body = JSON.parse(raw) as Record<string, unknown>;
      state.requests.push(body);
      try {
        const result = await handler(body);
        if (typeof result === 'number') res.writeHead(result).end('{"message":"failure"}');
        else res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
      } finally {
        inFlight--;
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));

  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    state,
    setHandler(next: Handler) {
      handler = next;
    },
    reset() {
      handler = () => okResponse('ok\n');
      state.maxInFlight = 0;
      state.requests = [];
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
