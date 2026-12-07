import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { TokenClaims } from '@pairprep/shared';
import { verifyToken } from '@pairprep/shared/server';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../config';

type AuthedRequest = Request & { participant?: TokenClaims };

function readBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

/** Reads the participant token, if any, without requiring it. */
export function optionalParticipant(req: Request, secret: string): TokenClaims | null {
  const token = readBearer(req);
  return token ? verifyToken(token, secret) : null;
}

/**
 * Requires a valid participant token for the room in the `:id` route param.
 * Use `HostGuard` instead when only the host may call.
 */
@Injectable()
export class ParticipantGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const claims = optionalParticipant(req, this.config.TOKEN_SECRET);
    if (!claims) throw new UnauthorizedException('Missing or invalid participant token');
    if (claims.rid !== req.params.id) throw new ForbiddenException('Token is for another room');
    req.participant = claims;
    return true;
  }
}

/** Like ParticipantGuard, but only the room host passes. */
@Injectable()
export class HostGuard extends ParticipantGuard {
  override canActivate(context: ExecutionContext): boolean {
    super.canActivate(context);
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (req.participant?.role !== 'host') throw new ForbiddenException('Only the host can do this');
    return true;
  }
}

export const CurrentParticipant = createParamDecorator(
  (_: unknown, context: ExecutionContext): TokenClaims => {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (!req.participant) throw new UnauthorizedException();
    return req.participant;
  },
);
