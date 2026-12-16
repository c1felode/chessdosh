BEGIN;

UPDATE "School"
SET "adminIds" = ARRAY[]::TEXT[]
WHERE "adminIds" IS NULL;

UPDATE "InterSchoolTournament"
SET "schoolIds" = ARRAY[]::TEXT[]
WHERE "schoolIds" IS NULL;

ALTER TABLE "School"
  ALTER COLUMN "adminIds" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "adminIds" SET NOT NULL;

ALTER TABLE "InterSchoolTournament"
  ALTER COLUMN "schoolIds" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "schoolIds" SET NOT NULL;

CREATE TABLE "InterSchoolMatch" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "schoolAId" TEXT NOT NULL,
  "schoolBId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InterSchoolMatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InterSchoolMatch_tournamentId_matchId_key"
  ON "InterSchoolMatch"("tournamentId", "matchId");
CREATE INDEX "InterSchoolMatch_tournamentId_status_idx"
  ON "InterSchoolMatch"("tournamentId", "status");

COMMIT;
