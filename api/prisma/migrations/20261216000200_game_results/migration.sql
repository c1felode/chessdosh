BEGIN;

-- CreateEnum
CREATE TYPE "GameResult" AS ENUM ('WHITE_WIN', 'BLACK_WIN', 'DRAW');

-- CreateEnum
CREATE TYPE "GameTermination" AS ENUM ('checkmate', 'stalemate', 'draw', 'agreement', 'timeout', 'resign');

-- CreateTable
CREATE TABLE "Game" (
    "id" UUID NOT NULL,
    "whiteId" TEXT NOT NULL,
    "blackId" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "baseSeconds" INTEGER NOT NULL,
    "incSeconds" INTEGER NOT NULL,
    "result" "GameResult" NOT NULL,
    "termination" "GameTermination" NOT NULL,
    "fen" TEXT NOT NULL,
    "pgn" TEXT NOT NULL,
    "moves" TEXT[],
    "lastFrom" TEXT,
    "lastTo" TEXT,
    "lastPromotion" TEXT,
    "whiteClockMs" INTEGER NOT NULL,
    "blackClockMs" INTEGER NOT NULL,
    "whiteRatingBefore" INTEGER,
    "blackRatingBefore" INTEGER,
    "whiteRatingAfter" INTEGER,
    "blackRatingAfter" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Game_whiteId_endedAt_idx" ON "Game"("whiteId", "endedAt");

-- CreateIndex
CREATE INDEX "Game_blackId_endedAt_idx" ON "Game"("blackId", "endedAt");

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_whiteId_fkey" FOREIGN KEY ("whiteId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_blackId_fkey" FOREIGN KEY ("blackId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
