import { Controller, Get, Inject, Param, Req } from '@nestjs/common';
import { LANGUAGES } from '@pairprep/shared';
import type { Request } from 'express';
import { normalizeClientIp } from '../common/ip';
import { optionalParticipant } from '../common/participant.guard';
import { APP_CONFIG, type AppConfig } from '../config';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { ProblemsService } from './problems.service';

@Controller()
export class ProblemsController {
  constructor(
    private readonly problems: ProblemsService,
    private readonly rateLimit: RateLimitService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('problems')
  list() {
    return this.problems.list();
  }

  /** Hints are included only when the caller presents a host token. */
  @Get('problems/:slug')
  async get(@Param('slug') slug: string, @Req() req: Request) {
    const ip = normalizeClientIp(req.ip);
    await this.rateLimit.enforce([
      { key: `problems:get:ip:${ip}`, capacity: 60, refillPerSecond: 60 / 60 },
    ]);
    const claims = optionalParticipant(req, this.config.TOKEN_SECRET);
    return this.problems.get(slug, { hintsForRoom: claims?.role === 'host' ? claims.rid : null });
  }

  @Get('languages')
  languages() {
    return LANGUAGES.map(({ id, label }) => ({ id, label }));
  }
}
