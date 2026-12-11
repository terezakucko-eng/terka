-- Reformer special, „Víš, že…?“ (přání studia 1. 12.): „…se tam prý ani nemusel zapisovat“ nikomu nic neřekne. Místo toho
-- historka ze stejného zdroje: Balanchine k Pilatesovi poslal tanečnici Romanu Kryzanowskou se slabými kotníky – z ní se
-- stala jeho nejvěrnější žačka. Jen dokud je tam text z 0201; opakované spuštění nic nezmění.
UPDATE "class_types" SET "fun_facts" = replace("fun_facts",
  $o$Do Pilatesova newyorského studia chodily i hvězdy tance. Slavný choreograf George Balanchine se tam prý ani nemusel zapisovat.$o$,
  $n$Do Pilatesova newyorského studia chodily i hvězdy tance. Slavný choreograf George Balanchine tam občas cvičil sám a posílal k Pilatesovi i své tanečnice – třeba mladou Romanu Kryzanowskou se slabými kotníky. Z ní se pak stala Pilatesova nejvěrnější žačka.$n$)
WHERE ("id" = '907efc90-899b-47a0-906f-6e4b41357c27' OR "slug" = 'reformer-special') AND "fun_facts" LIKE '%se tam prý ani nemusel zapisovat%';
