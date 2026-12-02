-- Shorter public URL for Miss Kainat. Additive and idempotent: only touches her own row, and only if the new slug is free.
UPDATE "GermanTeacher" SET "slug" = 'kainat' WHERE "id" = 'kainat-iftikhar' AND "slug" = 'kainat-iftikhar' AND NOT EXISTS (SELECT 1 FROM "GermanTeacher" WHERE "slug" = 'kainat');
