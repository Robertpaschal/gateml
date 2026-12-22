-- Store only a SHA-256 digest of each GateML API key, never the key itself.
-- Existing keys keep working: the digest below equals hashApiKey() in
-- src/common/api-key-hash.ts (SHA-256 of the UTF-8 key, lower-case hex).
-- sha256() is built into PostgreSQL 11 and later.

ALTER TABLE "ApiKey" ADD COLUMN "keyHash" TEXT;

UPDATE "ApiKey" SET "keyHash" = encode(sha256(convert_to("key", 'UTF8')), 'hex');

ALTER TABLE "ApiKey" ALTER COLUMN "keyHash" SET NOT NULL;

CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");

DROP INDEX IF EXISTS "ApiKey_key_idx";
DROP INDEX IF EXISTS "ApiKey_key_key";

ALTER TABLE "ApiKey" DROP COLUMN "key";
