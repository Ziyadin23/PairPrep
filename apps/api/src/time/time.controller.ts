import { Controller, Get, Header } from '@nestjs/common';

/**
 * The server's clock, so that browsers can agree on time. The shared room
 * timer is stored in server time; each browser estimates its own clock's
 * offset from this endpoint.
 */
@Controller('time')
export class TimeController {
  @Get()
  @Header('cache-control', 'no-store')
  now(): { now: number } {
    return { now: Date.now() };
  }
}
