BEGIN;
CREATE TABLE "Puzzle" (
    "id" TEXT PRIMARY KEY,
    "title" TEXT NOT NULL,
    "fen" TEXT NOT NULL,
    "solution" TEXT[] NOT NULL,
    "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 100 AND 3000)
);
INSERT INTO "Puzzle" ("id", "title", "fen", "solution", "rating") VALUES
    ('p001', 'Mat in one', '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1', ARRAY['Qg7'], 800),
    ('p002', 'Check with a rook', '7k/8/8/8/8/8/4R3/4K3 w - - 0 1', ARRAY['Re8+'], 900),
    ('p003', 'Knight move', 'r3k2r/8/8/8/3N4/8/8/4K3 w kq - 0 1', ARRAY['Nc6'], 1000);
COMMIT;
