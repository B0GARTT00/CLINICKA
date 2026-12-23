import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtSecrets } from './jwt-secrets';
import { PrismaService } from '../prisma/prisma.service';
import { createHmac } from 'node:crypto';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly secrets: JwtSecrets,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      // Throws rather than defaulting: a predictable access-token key would let
      // anyone mint an administrator token.
      secretOrKey: secrets.accessSecret,
    });
  }

  async validate(payload: {
    sub: string;
    email: string;
    roles: string[];
    patientId?: string | null;
    temporaryExpiresAt?: string | null;
    credentialVersion?: string;
  }) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { roles: { include: { role: true } } },
    });
    if (
      !user ||
      user.deletedAt ||
      user.status !== 'ACTIVE' ||
      (user.isTemporary && (!user.temporaryExpiresAt || user.temporaryExpiresAt <= new Date()))
    ) {
      throw new UnauthorizedException('Your account is inactive or your session has expired.');
    }
    const roles = user.roles.map(({ role }) => role.name);
    if (
      roles.length !== payload.roles.length ||
      roles.some((role) => !payload.roles.includes(role))
    ) {
      throw new UnauthorizedException('Your account role has changed. Sign in again.');
    }
    if (
      payload.credentialVersion &&
      payload.credentialVersion !==
        createHmac('sha256', this.secrets.accessSecret).update(user.passwordHash).digest('hex')
    ) {
      throw new UnauthorizedException('Your password has changed. Sign in again.');
    }
    return {
      id: user.id,
      email: user.email,
      roles,
      patientId: user.patientId,
      temporaryExpiresAt: user.temporaryExpiresAt?.toISOString(),
    };
  }
}
