-- Kombo pop-up (přání studia 30. 11.): dva obrázky vedle sebe – Barre + Brunch a Reformer Special – a pod nimi dvě
-- stejně velká tlačítka. Kód, který druhý obrázek ještě nezná, ukáže jen první. Jen dokud je v okně kombo z 0194;
-- co studio mezitím změnilo, zůstane. Opakované spuštění nic nezmění.
INSERT INTO "content" ("key", "value", "updated_at")
SELECT 'popupNext.image2', t."image_url", now()
FROM "class_types" t
WHERE t."slug" = 'reformer-special' AND COALESCE(t."image_url", '') <> ''
  AND EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.title' AND x."value" = 'Dvě akce, na které se budeš těšit ✨')
  AND NOT EXISTS (SELECT 1 FROM "content" x WHERE x."key" = 'popupNext.image2' AND x."value" <> '')
ON CONFLICT ("key") DO UPDATE SET "value" = excluded."value", "updated_at" = now();
--> statement-breakpoint
-- Kratší texty tlačítek, ať se vejdou vedle sebe i na telefonu.
UPDATE "content" SET "value" = CASE "key" WHEN 'popupNext.buttonLabel' THEN 'Barre + Brunch' ELSE 'Reformer Special' END, "updated_at" = now()
WHERE ("key" = 'popupNext.buttonLabel' AND "value" = 'Chci na Barre + Brunch')
   OR ("key" = 'popupNext.buttonLabel2' AND "value" = 'Chci na Reformer Special');
