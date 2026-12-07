/**
 * Public endpoints, baked in at build time. Relative values (`/api`, `/ws`)
 * resolve against the page's own origin, so one build works on any domain.
 */
const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const REALTIME = process.env.NEXT_PUBLIC_REALTIME_URL ?? 'ws://localhost:1234';

export const API_URL = API;

export function realtimeUrl(): string {
  if (!REALTIME.startsWith('/')) return REALTIME;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${REALTIME}`;
}
