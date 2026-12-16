BEGIN;

CREATE TYPE "FriendStatus" AS ENUM ('PENDING', 'ACCEPTED');

CREATE TABLE "Friendship" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "friendId" TEXT NOT NULL,
  "status" "FriendStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Friendship_userId_friendId_key"
  ON "Friendship"("userId", "friendId");
CREATE INDEX "Friendship_friendId_status_idx"
  ON "Friendship"("friendId", "status");

COMMIT;
