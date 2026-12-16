BEGIN;

CREATE TABLE "TelegramLink" (
  "userId" TEXT NOT NULL,
  "chatId" TEXT NOT NULL,
  "username" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TelegramLink_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "BoardScan" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "fen" TEXT,
  "status" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "BoardScan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "School" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "city" TEXT,
  "adminIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterSchoolTournament" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "schoolIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" TEXT NOT NULL DEFAULT 'UPCOMING',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InterSchoolTournament_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InterSchoolStanding" (
  "tournamentId" TEXT NOT NULL,
  "schoolId" TEXT NOT NULL,
  "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "wins" INTEGER NOT NULL DEFAULT 0,
  "draws" INTEGER NOT NULL DEFAULT 0,
  "losses" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "InterSchoolStanding_pkey" PRIMARY KEY ("tournamentId", "schoolId")
);

CREATE INDEX "BoardScan_userId_createdAt_idx" ON "BoardScan"("userId", "createdAt");
CREATE INDEX "School_name_idx" ON "School"("name");
CREATE INDEX "InterSchoolTournament_status_startsAt_idx" ON "InterSchoolTournament"("status", "startsAt");
CREATE INDEX "InterSchoolStanding_schoolId_idx" ON "InterSchoolStanding"("schoolId");

ALTER TABLE "InterSchoolStanding"
  ADD CONSTRAINT "InterSchoolStanding_tournamentId_fkey"
  FOREIGN KEY ("tournamentId") REFERENCES "InterSchoolTournament"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
