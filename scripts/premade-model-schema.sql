-- Additive, idempotent deployment: no existing tables or data are altered.
-- PremadeModel: admin-imported ready model tests (JSON pool) that the
-- auto-model flow picks from randomly per category/subject/variant.
CREATE TABLE IF NOT EXISTS "PremadeModel" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "variant" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "minutes" INTEGER NOT NULL,
  "totalMarks" INTEGER NOT NULL,
  "items" JSONB NOT NULL,
  "settings" JSONB NOT NULL,
  "source" TEXT NOT NULL DEFAULT "admin-import",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PremadeModel_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PremadeModel_category_subject_variant_idx"
  ON "PremadeModel"("category", "subject", "variant");
