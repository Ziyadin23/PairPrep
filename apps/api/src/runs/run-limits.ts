import type { TokenClaims } from '@pairprep/shared';
import type { BucketSpec } from '../ratelimit/ratelimit.service';

/**
 * Token buckets for code runs. A test submission costs one token, like a run.
 * Per participant: bursts of 6, 10 a minute. Per room: bursts of 15, 30 a minute.
 * Per IP: bursts of 20, 40 a minute (stops one client from minting many participants).
 */
export function runBuckets(claims: TokenClaims, ip: string): BucketSpec[] {
  return [
    { key: `run:participant:${claims.pid}`, capacity: 6, refillPerSecond: 10 / 60 },
    { key: `run:room:${claims.rid}`, capacity: 15, refillPerSecond: 30 / 60 },
    { key: `run:ip:${ip}`, capacity: 20, refillPerSecond: 40 / 60 },
  ];
}
