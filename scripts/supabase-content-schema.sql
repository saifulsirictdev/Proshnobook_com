-- Target: the NEW Supabase content store only. Never apply to Neon.
-- create_migration supplies the transaction. Fail on existing public tables;
-- do not silently accept a different schema or overwrite anything.
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_tables WHERE schemaname = 'public') THEN
    RAISE EXCEPTION 'EMPTY_CONTENT_TARGET_REQUIRED';
  END IF;
END $$;

CREATE TABLE public."Category" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "parentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Category_slug_key" ON public."Category"("slug");
ALTER TABLE public."Category" ADD CONSTRAINT "Category_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES public."Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE public."Post" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "slug" TEXT,
  "metaTitle" TEXT,
  "metaDescription" TEXT,
  "coverUrl" TEXT,
  "coverAlt" TEXT,
  "downloadUrl" TEXT,
  "categoryId" TEXT,
  "chapter" TEXT,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "published" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "excerpt" TEXT,
  "focusKeyword" TEXT,
  "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "views" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "Post_categoryId_fkey" FOREIGN KEY ("categoryId")
    REFERENCES public."Category"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Post_slug_key" ON public."Post"("slug");
CREATE INDEX "Post_views_idx" ON public."Post"("views");

CREATE TABLE public."Page" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "Page_slug_key" ON public."Page"("slug");

CREATE TABLE public."Notice" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "text" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE public."Testimonial" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "role" TEXT,
  "quote" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Server-side only. Even signed-in Supabase browser clients cannot read drafts
-- or write content. No permissive policies, auth changes or global grant changes.
ALTER TABLE public."Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Post" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Page" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Notice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Testimonial" ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public."Category", public."Post", public."Page", public."Notice", public."Testimonial" FROM PUBLIC, anon, authenticated;
