BEGIN;

CREATE TYPE "LeagueKind" AS ENUM ('MONTHLY_CLASS', 'WEEKLY');
CREATE TYPE "LeagueStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'FINISHED');

CREATE TABLE "League" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "LeagueKind" NOT NULL,
  "status" "LeagueStatus" NOT NULL DEFAULT 'ACTIVE',
  "classId" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "League_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeagueStanding" (
  "leagueId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "wins" INTEGER NOT NULL DEFAULT 0,
  "draws" INTEGER NOT NULL DEFAULT 0,
  "losses" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "LeagueStanding_pkey" PRIMARY KEY ("leagueId", "userId")
);

CREATE INDEX "League_kind_status_idx" ON "League"("kind", "status");
CREATE INDEX "League_classId_idx" ON "League"("classId");
CREATE INDEX "LeagueStanding_leagueId_points_idx" ON "LeagueStanding"("leagueId", "points");
CREATE INDEX "LeagueStanding_userId_idx" ON "LeagueStanding"("userId");

ALTER TABLE "LeagueStanding"
  ADD CONSTRAINT "LeagueStanding_leagueId_fkey"
  FOREIGN KEY ("leagueId") REFERENCES "League"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
