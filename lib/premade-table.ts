/**
 * Auto-provision the PremadeModel table on first use.
 *
 * The project ships no migration folder; the production database (Neon) is
 * migrated with additive, idempotent SQL. Calling this from the admin API
 * routes and the server action means the table exists the moment an admin
 * first touches the import/manage flow — no manual migration step needed.
 * Repeat calls are free: the guard keeps a single in-flight promise.
 */
let ensurePromise: Promise<void> | null = null;

export function ensurePremadeTable(client: {
  $executeRawUnsafe: (sql: string, ...values: unknown[]) => Promise<unknown>;
}): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await client.$executeRawUnsafe(`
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
          "source" TEXT NOT NULL DEFAULT 'admin-import',
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "PremadeModel_pkey" PRIMARY KEY ("id")
        );
      `);
      await client.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "PremadeModel_category_subject_variant_idx"
          ON "PremadeModel"("category", "subject", "variant");
      `);
    })().catch((e) => {
      // Allow a later request to try again.
      ensurePromise = null;
      throw e;
    });
  }
  return ensurePromise;
}
