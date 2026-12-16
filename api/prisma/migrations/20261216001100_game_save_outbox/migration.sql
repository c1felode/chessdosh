BEGIN;

CREATE TABLE "GameSaveOutbox" (
  "gameId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "GameSaveOutbox_pkey" PRIMARY KEY ("gameId")
);

CREATE INDEX "GameSaveOutbox_nextAttemptAt_idx"
  ON "GameSaveOutbox"("nextAttemptAt");

COMMIT;
