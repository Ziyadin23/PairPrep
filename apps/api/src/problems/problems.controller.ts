import { Controller, Get, Inject, Param, Req } from '@nestjs/common';
import { LANGUAGES } from '@pairprep/shared';
import type { Request } from 'express';
import { optionalParticipant } from '../common/participant.guard';
import { APP_CONFIG, type AppConfig } from '../config';
import { ProblemsService } from './problems.service';

@Controller()
export class ProblemsController {
  constructor(
    private readonly problems: ProblemsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('problems')
  list() {
    return this.problems.list();
  }

  /** Hints are included only when the caller presents a host token. */
  @Get('problems/:slug')
  get(@Param('slug') slug: string, @Req() req: Request) {
    const claims = optionalParticipant(req, this.config.TOKEN_SECRET);
    return this.problems.get(slug, { hintsForRoom: claims?.role === 'host' ? claims.rid : null });
  }

  @Get('languages')
  languages() {
    return LANGUAGES.map(({ id, label }) => ({ id, label }));
  }
}
