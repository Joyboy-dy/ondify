-- "Recommandé par Ondify": the team's selection, first on the home page. A category already
-- carrying that name becomes the selection rather than a second one being made.
UPDATE "category" SET "key" = 'picks' WHERE "nameKey" = 'recommandé par ondify' AND "key" IS NULL;
INSERT INTO "category" ("id", "name", "nameKey", "key")
VALUES ('category-picks', 'Recommandé par Ondify', 'recommandé par ondify', 'picks')
ON CONFLICT DO NOTHING;
