BEGIN;

CREATE TYPE "TournamentFormat" AS ENUM ('ROUND_ROBIN', 'SWISS', 'ARENA');
CREATE TYPE "TournamentStatus" AS ENUM ('OPEN', 'RUNNING', 'FINISHED');

ALTER TABLE "Game"
  ADD COLUMN "tournamentId" TEXT,
  ADD COLUMN "round" INTEGER;

CREATE TABLE "Tournament" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "creatorId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "format" "TournamentFormat" NOT NULL DEFAULT 'ROUND_ROBIN',
  "status" "TournamentStatus" NOT NULL DEFAULT 'OPEN',
  "baseSeconds" INTEGER NOT NULL,
  "incSeconds" INTEGER NOT NULL,
  "category" "Category" NOT NULL,
  "currentRound" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Participant" (
  "tournamentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "buchholz" DOUBLE PRECISION NOT NULL DEFAULT 0,

  CONSTRAINT "Participant_pkey" PRIMARY KEY ("tournamentId", "userId")
);

CREATE TABLE "TournamentPairing" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "round" INTEGER NOT NULL,
  "whiteId" TEXT NOT NULL,
  "blackId" TEXT NOT NULL,
  "gameId" TEXT,
  "resultApplied" BOOLEAN NOT NULL DEFAULT false,

  CONSTRAINT "TournamentPairing_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Participant_userId_idx" ON "Participant"("userId");
CREATE INDEX "TournamentPairing_tournamentId_round_idx"
  ON "TournamentPairing"("tournamentId", "round");
CREATE INDEX "TournamentPairing_gameId_idx" ON "TournamentPairing"("gameId");

CREATE UNIQUE INDEX "Participant_tournamentId_userId_key"
  ON "Participant"("tournamentId", "userId");
CREATE UNIQUE INDEX "TournamentPairing_tournamentId_round_whiteId_blackId_key"
  ON "TournamentPairing"("tournamentId", "round", "whiteId", "blackId");

ALTER TABLE "Participant"
  ADD CONSTRAINT "Participant_tournamentId_fkey"
  FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TournamentPairing"
  ADD CONSTRAINT "TournamentPairing_tournamentId_fkey"
  FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
