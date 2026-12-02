-- German teachers and student reviews. Strictly additive and idempotent:
-- creates new objects only, touches no existing table or row.

DO $$ BEGIN
  CREATE TYPE "GermanReviewStatus" AS ENUM ('DRAFT', 'PENDING', 'PUBLISHED', 'REJECTED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "GermanReviewSource" AS ENUM ('IMPORTED', 'PLATFORM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "GermanTeacher" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "imageUrl" TEXT,
  "imageAlt" TEXT,
  "headline" TEXT,
  "intro" TEXT,
  "philosophy" TEXT,
  "academicBackground" TEXT,
  "qualifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "experience" TEXT,
  "approach" TEXT,
  "specializations" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "levels" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "tagline" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GermanTeacher_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "GermanTeacher_slug_key" ON "GermanTeacher"("slug");
CREATE INDEX IF NOT EXISTS "GermanTeacher_active_sortOrder_idx" ON "GermanTeacher"("active", "sortOrder");

CREATE TABLE IF NOT EXISTS "GermanTeacherReview" (
  "id" TEXT NOT NULL,
  "teacherId" TEXT NOT NULL,
  "source" "GermanReviewSource" NOT NULL,
  "status" "GermanReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "idempotencyKey" TEXT,
  "contentHash" TEXT,
  "submitterHash" TEXT,
  "displayName" TEXT,
  "anonymous" BOOLEAN NOT NULL DEFAULT true,
  "title" TEXT,
  "content" TEXT NOT NULL,
  "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "courseLevel" TEXT,
  "batch" TEXT,
  "editorialTitle" TEXT,
  "featuredQuote" TEXT,
  "editorialTopic" TEXT,
  "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  "moderationNote" TEXT,
  "moderatedById" TEXT,
  "moderatedAt" TIMESTAMP(3),
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GermanTeacherReview_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GermanTeacherReview_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "GermanTeacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "GermanTeacherReview_teacherId_contentHash_key" ON "GermanTeacherReview"("teacherId", "contentHash");
CREATE UNIQUE INDEX IF NOT EXISTS "GermanTeacherReview_idempotencyKey_key" ON "GermanTeacherReview"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "GermanTeacherReview_teacherId_status_publishedAt_idx" ON "GermanTeacherReview"("teacherId", "status", "publishedAt");
CREATE INDEX IF NOT EXISTS "GermanTeacherReview_status_createdAt_idx" ON "GermanTeacherReview"("status", "createdAt");
