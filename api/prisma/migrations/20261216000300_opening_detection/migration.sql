BEGIN;

ALTER TABLE "Game"
  ADD COLUMN "openingTitle" TEXT,
  ADD COLUMN "openingEco" TEXT,
  ADD COLUMN "openingIsGambit" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "gambitName" TEXT;

COMMIT;
