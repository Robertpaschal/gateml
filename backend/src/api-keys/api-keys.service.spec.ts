import { Test, TestingModule } from '@nestjs/testing';
import { ApiKeysService }      from './api-keys.service';
import { PrismaService }       from '../prisma/prisma.service';
import { hashApiKey }          from '../common/api-key-hash';

const mockPrisma = {
  apiKey: {
    findMany:   jest.fn(),
    findFirst:  jest.fn(),
    findUnique: jest.fn(),
    create:     jest.fn(),
    update:     jest.fn(),
  },
};

describe('ApiKeysService', () => {
  let service: ApiKeysService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma.apiKey.update.mockResolvedValue({});
    const module: TestingModule = await Test.createTestingModule({
      providers: [ApiKeysService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(ApiKeysService);
  });

  describe('create', () => {
    it('stores only the hash and prefix, and returns the full key once', async () => {
      mockPrisma.apiKey.create.mockImplementation(async ({ data }) => ({
        id: 'k1', userId: data.userId, name: data.name, keyPrefix: data.keyPrefix, type: data.type,
        createdAt: new Date(), lastUsedAt: null, revokedAt: null,
      }));

      const result = await service.create('u1', 'CI', 'LIVE');

      const { data, select } = mockPrisma.apiKey.create.mock.calls[0][0];
      expect(data).not.toHaveProperty('key');
      expect(data.keyHash).toBe(hashApiKey(result.key));
      expect(data.keyPrefix).toBe(result.key.slice(0, 20));
      expect(select).not.toHaveProperty('keyHash');
      expect(result.key).toMatch(/^gml-sk-live_[0-9a-f]{48}$/);
      expect(result).not.toHaveProperty('keyHash');
    });
  });

  describe('validateAndTouch', () => {
    it('looks the key up by its hash, never by the raw key', async () => {
      const raw = 'gml-sk-live_abc';
      mockPrisma.apiKey.findUnique.mockResolvedValue({ id: 'k1', userId: 'u1', type: 'LIVE', revokedAt: null });

      const key = await service.validateAndTouch(raw);

      expect(mockPrisma.apiKey.findUnique).toHaveBeenCalledWith({ where: { keyHash: hashApiKey(raw) } });
      expect(key).toMatchObject({ id: 'k1', userId: 'u1' });
      expect(mockPrisma.apiKey.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'k1' } }));
    });

    it('accepts a key issued before hashing, because the migration stored the same digest', async () => {
      const legacy = 'gml-sk-test_' + 'a'.repeat(48);
      mockPrisma.apiKey.findUnique.mockImplementation(async ({ where }) =>
        where.keyHash === hashApiKey(legacy) ? { id: 'old', userId: 'u1', type: 'TEST', revokedAt: null } : null);

      await expect(service.validateAndTouch(legacy)).resolves.toMatchObject({ id: 'old' });
    });

    it('rejects unknown and revoked keys', async () => {
      mockPrisma.apiKey.findUnique.mockResolvedValueOnce(null);
      await expect(service.validateAndTouch('gml-sk-live_nope')).resolves.toBeNull();

      mockPrisma.apiKey.findUnique.mockResolvedValueOnce({ id: 'k2', userId: 'u1', type: 'LIVE', revokedAt: new Date() });
      await expect(service.validateAndTouch('gml-sk-live_revoked')).resolves.toBeNull();
      expect(mockPrisma.apiKey.update).not.toHaveBeenCalled();
    });
  });
});
