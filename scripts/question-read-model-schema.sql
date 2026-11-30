-- Prisma Postgres target ONLY. No canonical Question, auth, wallet or Setting table.
CREATE TABLE public."QuestionReadSnapshot" (
  "id" TEXT PRIMARY KEY,
  "sourceCapturedAt" TIMESTAMPTZ NOT NULL,
  "publishedAt" TIMESTAMPTZ,
  "rowCount" INTEGER NOT NULL CHECK ("rowCount" >= 0),
  "manifestHash" TEXT NOT NULL CHECK ("manifestHash" ~ '^[0-9a-f]{64}$')
);
CREATE TABLE public."QuestionReadItem" (
  "snapshotId" TEXT NOT NULL REFERENCES public."QuestionReadSnapshot"("id"),
  "id" TEXT NOT NULL,
  "revision" TEXT NOT NULL CHECK ("revision" ~ '^[0-9a-f]{64}$'),
  "payload" JSONB NOT NULL CHECK (jsonb_typeof("payload") = 'object' AND "payload"->>'id' = "id"),
  PRIMARY KEY ("snapshotId", "id")
);
CREATE TABLE public."QuestionReadHead" (
  "key" TEXT PRIMARY KEY CHECK ("key" = 'approved-v1'),
  "snapshotId" TEXT NOT NULL REFERENCES public."QuestionReadSnapshot"("id")
);
-- No client/browser roles or API are created. The operator connection is server-only.
ALTER TABLE public."QuestionReadSnapshot" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."QuestionReadItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."QuestionReadHead" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."QuestionReadSnapshot",public."QuestionReadItem",public."QuestionReadHead" FROM PUBLIC;
