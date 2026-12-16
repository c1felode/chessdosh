BEGIN;

CREATE TABLE "Homework" (
  "id" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "puzzleIds" TEXT[],
  "lessonIds" TEXT[],
  "dueAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Homework_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HomeworkProgress" (
  "homeworkId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "completed" TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "HomeworkProgress_pkey" PRIMARY KEY ("homeworkId", "userId")
);

CREATE TABLE "PlayoffBracket" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "rounds" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PlayoffBracket_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Homework_classId_dueAt_idx" ON "Homework"("classId", "dueAt");
CREATE INDEX "HomeworkProgress_userId_idx" ON "HomeworkProgress"("userId");
CREATE UNIQUE INDEX "PlayoffBracket_tournamentId_key" ON "PlayoffBracket"("tournamentId");

ALTER TABLE "HomeworkProgress"
  ADD CONSTRAINT "HomeworkProgress_homeworkId_fkey"
  FOREIGN KEY ("homeworkId") REFERENCES "Homework"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
