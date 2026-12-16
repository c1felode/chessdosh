BEGIN;

ALTER TABLE "TelegramLink"
  ADD COLUMN "verificationCode" TEXT,
  ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT false;

COMMIT;
