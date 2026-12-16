BEGIN;

CREATE TABLE "CoachCache" (
  "key" TEXT NOT NULL,
  "lang" "Language" NOT NULL,
  "text" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CoachCache_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "CoachExplanation" (
  "gameId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CoachExplanation_pkey" PRIMARY KEY ("gameId", "userId", "createdAt")
);

CREATE INDEX "CoachExplanation_gameId_userId_idx"
  ON "CoachExplanation"("gameId", "userId");

COMMIT;
