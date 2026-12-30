import { Injectable } from '@nestjs/common';
import { PrismaService }        from '../prisma/prisma.service';
import { FirebaseAdminService } from '../firebase/firebase-admin.service';
import { EmailService }         from '../email/email.service';
import { generateApiKey } from '../common/api-key-hash';

interface UpsertUserDto {
  firebaseUid:    string;
  email:          string;
  name?:          string | null;
  avatarUrl?:     string | null;
  provider:       string;
  emailVerified?: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma:   PrismaService,
    private readonly firebase: FirebaseAdminService,
    private readonly email:    EmailService,
  ) {}

  async upsert(dto: UpsertUserDto) {
    // OAuth providers (Google, GitHub, Apple) verify emails — treat them as verified
    // so users are reachable for campaigns. Also back-fills existing OAuth accounts
    // on next login since `update` includes emailVerified.
    const verified = dto.emailVerified ?? (dto.provider !== 'email');

    const user = await this.prisma.user.upsert({
      where:  { firebaseUid: dto.firebaseUid },
      update: { email: dto.email, name: dto.name, avatarUrl: dto.avatarUrl, emailVerified: verified },
      create: {
        firebaseUid:   dto.firebaseUid,
        email:         dto.email,
        name:          dto.name,
        avatarUrl:     dto.avatarUrl,
        provider:      dto.provider,
        emailVerified: verified,
      },
    });

    const keyCount  = await this.prisma.apiKey.count({ where: { userId: user.id } });
    const isNewUser = keyCount === 0;
    if (isNewUser) {
      await this.provisionForNewUser(user.id, user.email, user.name, dto.provider);
    }

    return user;
  }

  /** Called for both OAuth and in-house registrations. */
  async provisionForNewUser(userId: string, email: string, name: string | null, provider: string) {
    await this.provisionDefaultKeys(userId);
    this.email.sendWelcome(email, name);
    this.email.notifyAdminNewUser(email, name, provider);
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  /** Give new users a test key + live key + default routing config in Firestore. */
  private async provisionDefaultKeys(userId: string) {
    const test = generateApiKey('TEST');
    const live = generateApiKey('LIVE');

    await this.prisma.$transaction([
      this.prisma.apiKey.create({
        data: { userId, name: 'Default', keyHash: test.keyHash, keyPrefix: test.keyPrefix, type: 'TEST' },
      }),
      this.prisma.apiKey.create({
        data: { userId, name: 'Default', keyHash: live.keyHash, keyPrefix: live.keyPrefix, type: 'LIVE' },
      }),
    ]);

    // Routing config lives in Firestore — no PostgreSQL table needed.
    await this.firebase.setRoutingConfig(userId, {
      primaryModel:  'gpt-4o',
      fallbackChain: [
        { model: 'claude-sonnet-4-6', on: [429, 500, 502, 503] },
        { model: 'gpt-4o-mini',       on: [429, 500, 502, 503] },
      ],
    });

    return { testKey: test.raw, liveKey: live.raw };
  }
}
