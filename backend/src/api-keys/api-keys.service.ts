import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { generateApiKey, hashApiKey } from '../common/api-key-hash';
import { KeyType }       from '@prisma/client';

@Injectable()
export class ApiKeysService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.apiKey.findMany({
      where:   { userId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select:  { id: true, name: true, keyPrefix: true, type: true, createdAt: true, lastUsedAt: true },
    });
  }

  async create(userId: string, name: string, type: KeyType) {
    const { raw, keyPrefix, keyHash } = generateApiKey(type);

    const apiKey = await this.prisma.apiKey.create({
      data:   { userId, name, keyHash, keyPrefix, type },
      select: { id: true, userId: true, name: true, keyPrefix: true, type: true, createdAt: true, lastUsedAt: true, revokedAt: true },
    });

    // Return the full key once. Only its hash is stored, so it can never be shown again.
    return { ...apiKey, key: raw };
  }

  async revoke(id: string, userId: string) {
    const key = await this.prisma.apiKey.findFirst({ where: { id, userId, revokedAt: null } });
    if (!key) throw new NotFoundException('API key not found.');
    return this.prisma.apiKey.update({ where: { id }, data: { revokedAt: new Date() } });
  }

  /** Called by ApiKeyGuard — validates key and updates lastUsedAt. */
  async validateAndTouch(key: string) {
    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash: hashApiKey(key) },
    });
    if (!apiKey || apiKey.revokedAt) return null;

    // Fire-and-forget timestamp update
    this.prisma.apiKey
      .update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);

    return apiKey;
  }
}
