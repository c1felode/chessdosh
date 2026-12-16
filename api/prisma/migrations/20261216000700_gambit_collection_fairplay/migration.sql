BEGIN;

CREATE TABLE "GambitSeen" (
  "userId" TEXT NOT NULL,
  "gambit" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 1,
  "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GambitSeen_pkey" PRIMARY KEY ("userId", "gambit")
);

CREATE TABLE "FairPlayFlag" (
  "id" TEXT NOT NULL,
  "gameId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "FairPlayFlag_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GambitSeen_gambit_idx" ON "GambitSeen"("gambit");
CREATE INDEX "FairPlayFlag_gameId_idx" ON "FairPlayFlag"("gameId");
CREATE INDEX "FairPlayFlag_userId_idx" ON "FairPlayFlag"("userId");

ALTER TABLE "GambitSeen"
  ADD CONSTRAINT "GambitSeen_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
