import { Controller, Get } from '@nestjs/common';
import { SigningService } from './signing.service';

@Controller('signing-key')
export class SigningController {
  constructor(private readonly signing: SigningService) {}

  /** The public key browsers use to check signed results and hints. */
  @Get()
  key(): { alg: 'Ed25519'; publicKey: string } {
    return { alg: 'Ed25519', publicKey: this.signing.publicKey };
  }
}
