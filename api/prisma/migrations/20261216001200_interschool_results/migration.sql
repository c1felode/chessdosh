BEGIN;

CREATE TABLE "InterSchoolResult" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "schoolId" TEXT NOT NULL,
  "result" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InterSchoolResult_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InterSchoolResult_tournamentId_matchId_schoolId_key"
  ON "InterSchoolResult"("tournamentId", "matchId", "schoolId");
CREATE INDEX "InterSchoolResult_tournamentId_matchId_idx"
  ON "InterSchoolResult"("tournamentId", "matchId");

COMMIT;
