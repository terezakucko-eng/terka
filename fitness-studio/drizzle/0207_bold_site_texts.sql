-- Tučně důležitá slova v textech webu (přání studia 1. 12.): úvodní stránka (úvod, claim, prohlídka studia, tři kroky),
-- úvod přehledu lekcí, kombo pop-up a lišta. **takhle** se ukáže tučně (Em). Mění se jen konkrétní slovní spojení, jen
-- když v textu jsou a ještě nejsou tučně – zbytek textu studia zůstane, jak je. Opakované spuštění nic nezmění.
UPDATE "content" SET "value" = replace("value", 'Energie, síla, rovnováha nebo chvíle pro sebe', '**Energie, síla, rovnováha nebo chvíle pro sebe**'), "updated_at" = now()
WHERE "key" IN ('homeCharacter.lead') AND strpos("value", 'Energie, síla, rovnováha nebo chvíle pro sebe') > 0 AND strpos("value", '**Energie, síla, rovnováha nebo chvíle pro sebe**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Tenhle čas je tvůj.', '**Tenhle čas je tvůj.**'), "updated_at" = now()
WHERE "key" IN ('site.claim') AND strpos("value", 'Tenhle čas je tvůj.') > 0 AND strpos("value", '**Tenhle čas je tvůj.**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Reformery, kettlebelly, spousta dalšího nářadí, cardio zóna i mini-posilovna', '**Reformery, kettlebelly, spousta dalšího nářadí, cardio zóna i mini-posilovna**'), "updated_at" = now()
WHERE "key" IN ('homeTour.text') AND strpos("value", 'Reformery, kettlebelly, spousta dalšího nářadí, cardio zóna i mini-posilovna') > 0 AND strpos("value", '**Reformery, kettlebelly, spousta dalšího nářadí, cardio zóna i mini-posilovna**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Nápoje na lekce zdarma.', '**Nápoje na lekce zdarma.**'), "updated_at" = now()
WHERE "key" IN ('homeTour.text') AND strpos("value", 'Nápoje na lekce zdarma.') > 0 AND strpos("value", '**Nápoje na lekce zdarma.**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'první lekci od nás dostaneš zdarma', '**první lekci od nás dostaneš zdarma**'), "updated_at" = now()
WHERE "key" IN ('homeSteps.s1Text', 'homeSteps.s2Text', 'homeSteps.s3Text') AND strpos("value", 'první lekci od nás dostaneš zdarma') > 0 AND strpos("value", '**první lekci od nás dostaneš zdarma**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Zapiš se do pořadníku', '**Zapiš se do pořadníku**'), "updated_at" = now()
WHERE "key" IN ('homeSteps.s1Text', 'homeSteps.s2Text', 'homeSteps.s3Text') AND strpos("value", 'Zapiš se do pořadníku') > 0 AND strpos("value", '**Zapiš se do pořadníku**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Storno zdarma do 12 h před lekcí', '**Storno zdarma do 12 h před lekcí**'), "updated_at" = now()
WHERE "key" IN ('homeSteps.s1Text', 'homeSteps.s2Text', 'homeSteps.s3Text') AND strpos("value", 'Storno zdarma do 12 h před lekcí') > 0 AND strpos("value", '**Storno zdarma do 12 h před lekcí**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Vyber si podle nálady!', '**Vyber si podle nálady!**'), "updated_at" = now()
WHERE "key" IN ('classes.intro') AND strpos("value", 'Vyber si podle nálady!') > 0 AND strpos("value", '**Vyber si podle nálady!**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", '🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30', '**🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30**'), "updated_at" = now()
WHERE "key" IN ('popupNext.text', 'popup.text') AND strpos("value", '🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30') > 0 AND strpos("value", '**🥐 Barre + Brunch · soboty 12. 12. a 23. 1. v 8:30**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", '✨ Reformer Special · pátek 29. 1. v 16:00', '**✨ Reformer Special · pátek 29. 1. v 16:00**'), "updated_at" = now()
WHERE "key" IN ('popupNext.text', 'popup.text') AND strpos("value", '✨ Reformer Special · pátek 29. 1. v 16:00') > 0 AND strpos("value", '**✨ Reformer Special · pátek 29. 1. v 16:00**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Barre + Brunch', '**Barre + Brunch**'), "updated_at" = now()
WHERE "key" IN ('promoBarNext.text', 'promoBar.text') AND strpos("value", 'Barre + Brunch') > 0 AND strpos("value", '**Barre + Brunch**') = 0;
--> statement-breakpoint
UPDATE "content" SET "value" = replace("value", 'Reformer Special', '**Reformer Special**'), "updated_at" = now()
WHERE "key" IN ('promoBarNext.text', 'promoBar.text') AND strpos("value", 'Reformer Special') > 0 AND strpos("value", '**Reformer Special**') = 0;
--> statement-breakpoint
-- Překlep v prohlídce studia: „spoku s dalšími drobnostmi“ → „spolu s dalšími drobnostmi“.
UPDATE "content" SET "value" = replace("value", 'spoku s dalšími drobnostmi', 'spolu s dalšími drobnostmi'), "updated_at" = now()
WHERE "key" = 'homeTour.text' AND strpos("value", 'spoku s dalšími drobnostmi') > 0;
