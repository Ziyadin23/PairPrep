import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRedis, type Redis } from '../common/redis';

export interface BucketSpec {
  /** Redis key suffix, for example `run:participant:<id>`. */
  key: string;
  /** Maximum burst. */
  capacity: number;
  /** Tokens added per second. */
  refillPerSecond: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Milliseconds until every bucket has enough tokens again. 0 when allowed. */
  retryAfterMs: number;
}

/**
 * Token bucket check over several buckets at once. Tokens are taken from all
 * buckets only if every bucket has enough, so a request rejected by the room
 * limit does not also use up the participant's tokens. Uses the Redis clock so
 * that several API instances agree on time.
 */
const TOKEN_BUCKET_LUA = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local cost = tonumber(ARGV[1])
local n = #KEYS
local tokens = {}
local wait = 0
for i = 1, n do
  local capacity = tonumber(ARGV[2 + (i - 1) * 2])
  local per_ms = tonumber(ARGV[3 + (i - 1) * 2]) / 1000
  local data = redis.call('HMGET', KEYS[i], 'tokens', 'ts')
  local current = tonumber(data[1]) or capacity
  local ts = tonumber(data[2]) or now
  current = math.min(capacity, current + math.max(0, now - ts) * per_ms)
  tokens[i] = current
  if current < cost then
    wait = math.max(wait, math.ceil((cost - current) / per_ms))
  end
end
local allowed = wait == 0
if not allowed then return {0, wait} end
for i = 1, n do
  local capacity = tonumber(ARGV[2 + (i - 1) * 2])
  local per_ms = tonumber(ARGV[3 + (i - 1) * 2]) / 1000
  local value = tokens[i] - cost
  redis.call('HSET', KEYS[i], 'tokens', tostring(value), 'ts', now)
  redis.call('PEXPIRE', KEYS[i], math.ceil(capacity / per_ms) + 1000)
end
return {1, 0}
`;

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);

  constructor(@InjectRedis() private readonly redis: Redis) {}

  async take(buckets: BucketSpec[], cost = 1): Promise<RateLimitResult> {
    const keys = buckets.map((b) => `ratelimit:${b.key}`);
    const args = [cost, ...buckets.flatMap((b) => [b.capacity, b.refillPerSecond])];
    const [allowed, wait] = (await this.redis.eval(
      TOKEN_BUCKET_LUA,
      keys.length,
      ...keys,
      ...args,
    )) as [number, number];
    return { allowed: allowed === 1, retryAfterMs: wait };
  }

  /**
   * Throws 429 with a Retry-After header value if any bucket is empty, or 503
   * if Redis cannot be reached: without it there is no limit to enforce.
   */
  async enforce(buckets: BucketSpec[], cost = 1): Promise<void> {
    let result: RateLimitResult;
    try {
      result = await this.take(buckets, cost);
    } catch (err) {
      this.logger.error(`Rate limit check failed: ${String(err)}`);
      throw new ServiceUnavailableException(
        'PairPrep is temporarily unavailable. Try again in a moment.',
      );
    }
    if (!result.allowed) {
      throw new RateLimitedException(Math.max(1, Math.ceil(result.retryAfterMs / 1000)));
    }
  }
}

export class RateLimitedException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Try again in ${retryAfterSeconds}s.`,
        retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
