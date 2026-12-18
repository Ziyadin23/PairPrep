import { Body, Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  type CustomTestsInput,
  customTestsSchema,
  type RunInput,
  runSchema,
  type SubmissionInput,
  submissionSchema,
  type TokenClaims,
} from '@pairprep/shared';
import type { Request } from 'express';
import { normalizeClientIp } from '../common/ip';
import { CurrentParticipant, ParticipantGuard } from '../common/participant.guard';
import { RoomIdPipe } from '../common/room-id.pipe';
import { ZodPipe } from '../common/zod.pipe';
import { RunsService } from './runs.service';

@Controller('rooms/:id')
@UseGuards(ParticipantGuard)
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  @Post('runs')
  @HttpCode(200)
  run(
    @Param('id', RoomIdPipe) _roomId: string,
    @CurrentParticipant() claims: TokenClaims,
    @Req() req: Request,
    @Body(new ZodPipe(runSchema)) body: RunInput,
  ) {
    return this.runs.run(claims, normalizeClientIp(req.ip), body);
  }

  @Post('submissions')
  @HttpCode(200)
  submit(
    @Param('id', RoomIdPipe) _roomId: string,
    @CurrentParticipant() claims: TokenClaims,
    @Req() req: Request,
    @Body(new ZodPipe(submissionSchema)) body: SubmissionInput,
  ) {
    return this.runs.submit(claims, normalizeClientIp(req.ip), body);
  }

  @Post('custom-tests')
  @HttpCode(200)
  customTests(
    @Param('id', RoomIdPipe) _roomId: string,
    @CurrentParticipant() claims: TokenClaims,
    @Req() req: Request,
    @Body(new ZodPipe(customTestsSchema)) body: CustomTestsInput,
  ) {
    return this.runs.customTests(claims, normalizeClientIp(req.ip), body);
  }
}
