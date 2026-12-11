/**
 * Every editable text and image on the website, with its default.
 * Admin → Obsah webu edits these; a key missing in the DB shows the default.
 *
 * Placeholders usable in any text: {{storno_hodin}}, {{storno_vyjimky}} (lessons with their own window, e.g. " (u lekcí Reformer fusion a Fitness brunch 24 h)"), {{prohresky}}, {{prohresky_dni}}, {{pauza_dni}}, {{rezervace_dni}}, {{rezervace_dni_clenove}}, {{rezervace_okno}}, {{rezervace_okno_clenove}},
 * {{platba_minut}}, {{prevod_hodin}}, {{prevod_pred_lekci}}, {{ranni_lekce_do}}, {{ranni_prevod_do}}, {{vstupy_zdarma}}, {{platnost_zdarma}}, {{firma}}, {{ico}},
 * {{adresa}}, {{email}}, {{telefon}}.
 */

export type FieldType = "text" | "textarea" | "richtext" | "image" | "url";

export type FieldDef = {
  label: string;
  type: FieldType;
  default: string;
  hint?: string;
  /** May be left empty – the line then disappears from the website. */
  optional?: boolean;
};

export type SectionDef = {
  title: string;
  /** Page the section appears on (for the "Upravit tuto stránku" button). */
  page: string;
  fields: Record<string, FieldDef>;
};

const t = (label: string, def: string, hint?: string): FieldDef => ({ label, type: "text", default: def, hint });
const ta = (label: string, def: string, hint?: string): FieldDef => ({ label, type: "textarea", default: def, hint });
const rich = (label: string, def: string): FieldDef => ({
  label,
  type: "richtext",
  default: def,
  hint: "Formátuj tlačítky nad textem. Enter = nový odstavec, Shift+Enter = nový řádek.",
});
const OPT_HINT = "Můžeš nechat prázdné – řádek na webu zmizí.";
const opt = (label: string, def: string): FieldDef => ({ label, type: "text", default: def, hint: OPT_HINT, optional: true });
const optArea = (label: string, def: string): FieldDef => ({ label, type: "textarea", default: def, hint: OPT_HINT, optional: true });
const img = (label: string, def: string): FieldDef => ({ label, type: "image", default: def });
const url = (label: string, def: string): FieldDef => ({ label, type: "url", default: def });

/** More photos for the home page hero – they take turns with the first one. */
const heroSlide = (n: number) => ({
  [`image${n}`]: {
    label: `Fotka ${n} (nepovinná)`,
    type: "image",
    default: "",
    optional: true,
    hint: "Když vyplníš víc fotek, na úvodu se každé 3 vteřiny jemně prolnou. Na výšku, hlavní motiv doprostřed. Prázdné = fotka se nepoužije.",
  } satisfies FieldDef,
  [`imageAlt${n}`]: opt(`Fotka ${n} – popis (pro nevidomé)`, ""),
});

const value = (n: number, title: string, sub: string) => ({
  [`v${n}Title`]: t(`Hodnota ${n} – název`, title),
  [`v${n}Sub`]: t(`Hodnota ${n} – podtitul`, sub),
});

/** The pop-up's fields – the current one and the next one planned from a date. */
const PROMO_FIELDS = {
      text: {
        label: "Text lišty",
        type: "text",
        default: "",
        optional: true,
        hint: "Např. „−20 % na první permanentku do neděle“. Prázdné = lišta se nezobrazuje.",
      },
      linkLabel: opt("Text odkazu", "Chci to"),
      linkUrl: t("Kam odkaz vede", "/cenik", "Stránka webu (/cenik, /masaze…) nebo celá adresa https://…"),
      linkLabel2: {
        label: "Text druhého odkazu (nepovinné)",
        type: "text",
        default: "",
        optional: true,
        hint: "Když lišta zve na dvě věci najednou – druhé tlačítko vedle prvního. Prázdné = jen jedno.",
      },
      linkUrl2: opt("Kam vede druhý odkaz", ""),
      linkLabel3: {
        label: "Text třetího odkazu (nepovinné)",
        type: "text",
        default: "",
        optional: true,
        hint: "Když lišta zve na tři věci – třetí tlačítko vedle druhého, např. „✨ Reformer 29. 1.“. Prázdné = jen dvě.",
      },
      linkUrl3: opt("Kam vede třetí odkaz", ""),
      until: {
        label: "Zobrazovat do (včetně)",
        type: "text",
        default: "",
        optional: true,
        hint: "Datum ve tvaru 2026-10-31. Po něm lišta sama zmizí. Prázdné = pořád.",
      },
      showSpots: {
        label: "Ukázat volná místa v liště",
        type: "text",
        default: "",
        optional: true,
        hint: "Napiš „ano“ a když odkaz vede na lekci (/rozvrh/…), lišta ukáže, kolik zbývá míst („Zbývají už jen 3 místa!“) – počítá se pokaždé znovu. Prázdné = neukazovat.",
      },
      countdown: {
        label: "Odpočet v liště (nepovinné)",
        type: "textarea",
        default: "",
        optional: true,
        hint: "Konec akce a za svislou čarou slovo před odpočtem, např. „2026-11-30 | zbývá“ (do konce dne) nebo „2026-11-30 18:00 | zbývá“. Další termín na nový řádek – naskočí po prvním. Po posledním odpočet zmizí. Prázdné = bez odpočtu.",
      },
} satisfies Record<string, FieldDef>;

const POPUP_FIELDS = {
  title: {
    label: "Nadpis",
    type: "text",
    default: "",
    optional: true,
    hint: "Prázdné = okno se nezobrazuje. Každý návštěvník ho uvidí jednou; po změně textu znovu.",
  },
  text: optArea("Text", ""),
  image: {
    label: "Obrázek (nepovinný)",
    type: "image",
    default: "",
    optional: true,
    hint: "Na šířku 16 : 9 (např. 1600 × 900). Hotový plakát? Nech text prázdný – ukáže se jen obrázek (klik vede na odkaz prvního tlačítka) a pod ním tlačítka.",
  },
  imageMobile: {
    label: "Obrázek na mobil (nepovinný)",
    type: "image",
    default: "",
    optional: true,
    hint: "Na výšku 4 : 5 (např. 1080 × 1350) s větším písmem – na telefonu se ukáže místo obrázku na šířku, jehož text je tam moc drobný. Prázdné = i na mobilu ten na šířku.",
  },
  image2: {
    label: "Druhý obrázek (nepovinný)",
    type: "image",
    default: "",
    optional: true,
    hint: "Když okno zve na dvě věci – dva obrázky vedle sebe (každý vede tam, kam jeho tlačítko) a obě tlačítka stejně velká. Prázdné = jeden obrázek.",
  },
  image3: {
    label: "Třetí obrázek (nepovinný)",
    type: "image",
    default: "",
    optional: true,
    hint: "Když okno zve na tři akce – pod textem se ukážou tři karty pod sebou: obrázek, datum a čas, název akce a tlačítko. Patří k nim tlačítko 1, 2 a třetí tlačítko níže; jejich text je výzva na kartě (např. „Jdu se vyřádit“). Vede-li tlačítko na lekci (/rozvrh/…), název, datum a čas se doplní z rozvrhu a po začátku lekce karta zmizí. Prázdné = nejvýš dva obrázky.",
  },
  buttonLabel: opt("Text tlačítka", "Chci to"),
  buttonUrl: t(
    "Kam tlačítko vede",
    "/cenik",
    "Stránka webu (/cenik, /rozvrh…) nebo celá adresa https://…. Vede na konkrétní lekci (/rozvrh/…)? Pod tlačítkem můžeš ukázat počet volných míst (pole níže).",
  ),
  buttonLabel2: {
    label: "Druhé tlačítko – text (nepovinné)",
    type: "text",
    default: "",
    optional: true,
    hint: "Stačí jedno tlačítko? Nech druhé tlačítko prázdné (text i odkaz) – ukáže se jen první.",
  },
  buttonUrl2: opt("Druhé tlačítko – kam vede", ""),
  buttonLabel3: {
    label: "Třetí tlačítko (hlavní navrch) – text (nepovinné)",
    type: "text",
    default: "",
    optional: true,
    hint: "Ukáže se přes celou šířku nad ostatními tlačítky a ta pak budou menší – např. „Rezervovat výhodně obě lekce“. Se třetím obrázkem je to třetí akce (karta). Prázdné = nic navrch.",
  },
  buttonUrl3: opt("Třetí tlačítko (hlavní navrch) – kam vede", ""),
  benefit: {
    label: "Karta 1 – co ti akce dá (jen u tří karet)",
    type: "text",
    default: "",
    optional: true,
    hint: "Jedna krátká věta pod názvem první akce, např. „Vytančíš ze sebe předvánoční shon a naladíš se na svátky.“ Ukáže se jen se třetím obrázkem. Prázdné = bez věty.",
  },
  benefit2: opt("Karta 2 – co ti akce dá", ""),
  benefit3: opt("Karta 3 – co ti akce dá", ""),
  repeatDay: {
    label: "Ukázat znovu každý (den v týdnu)",
    type: "text",
    default: "",
    optional: true,
    hint: "Např. „středa“ – ten den okno vyskočí znovu i těm, kdo ho už zavřeli (jednou za den). Prázdné = každému jen jednou.",
  },
  showSpots: {
    label: "Ukázat volná místa pod tlačítkem",
    type: "text",
    default: "",
    optional: true,
    hint: "Napiš „ano“ a u tlačítka, které vede na lekci (/rozvrh/…), se ukáže, kolik zbývá volných míst. Prázdné = neukazovat.",
  },
  until: {
    label: "Zobrazovat do (včetně)",
    type: "text",
    default: "",
    optional: true,
    hint: "Datum ve tvaru 2026-10-31. Po něm okno samo zmizí. Prázdné = pořád.",
  },
  countdown: {
    label: "Odpočet (nepovinné)",
    type: "textarea",
    default: "",
    optional: true,
    hint: "Konec akce a za svislou čarou text nad odpočtem, např. „2026-11-30 | Přihlášky končí za“ (do konce dne) nebo „2026-11-30 18:00 | …“. Další termín na nový řádek – po skončení prvního naskočí sám. Po posledním odpočet zmizí. Prázdné = bez odpočtu.",
  },
} satisfies Record<string, FieldDef>;

export const SECTIONS = {
  site: {
    title: "Kontakty a značka",
    page: "*",
    fields: {
      tagline: t("Claim (tagline)", "Každý má svou cestu."),
      claim: opt("Claim (motto)", "More life. Better humans."),
      description: ta(
        "Popis webu pro Google a sdílení",
        "Studio pohybu a rovnováhy. Tanec, pilates, silový trénink a komunita lidí, kteří jdou svou cestou. Rezervuj si lekci online během pár vteřin.",
      ),
      keywords: {
        label: "Hledané výrazy pro celý web (čárkou)",
        type: "textarea",
        default:
          "fitness Ostrava, fitko Ostrava, fitko pro ženy, fitness studio Ostrava, skupinové lekce Ostrava, skupinové cvičení, cvičení Ostrava, cvičení pro ženy, cvičení pro začátečníky, Ostrava-Jih, masáže Ostrava, MOVE IN ZONE",
        hint: "Obecné výrazy o studiu. Výrazy k jednotlivým lekcím (zumba, pilates…) patří k lekci v Administrace → Lekce – na web se dostanou, až bude lekce aktivní.",
        optional: true,
      },
      pillars: opt("Pilíře (patička)", "Pohyb · Lidé · Příroda · Harmonie"),
      email: t("E-mail", "ahoj@octopush.fit"),
      phone: t("Telefon", "+420 777 000 000"),
      street: t("Ulice a číslo", "Doplňte ulici 123"),
      zip: t("PSČ", "700 30"),
      city: t("Město", "Ostrava"),
      mapUrl: url("Odkaz na mapu", "https://maps.google.com/?q=Ostrava"),
      companyName: t("Provozovatel (firma)", "OCTOPUSH s.r.o."),
      ico: t("IČO", "00000000"),
      instagram: url("Instagram", "https://www.instagram.com/"),
      facebook: url("Facebook", "https://www.facebook.com/"),
      whatsapp: url("WhatsApp skupina/kontakt", "", ),
    },
  },
  promoBar: {
    title: "Akční lišta (nahoře na webu)",
    page: "/",
    fields: PROMO_FIELDS,
  },
  promoBarNext: {
    title: "Další akční lišta (naplánovaná)",
    page: "/",
    fields: {
      from: {
        label: "Zobrazovat od",
        type: "text",
        default: "",
        optional: true,
        hint: "Datum ve tvaru 2026-12-01. Od toho dne se ukáže místo lišty výše. Prázdné = nezobrazuje se.",
      },
      alternate: {
        label: "Střídat po dnech s lištou výše",
        type: "text",
        default: "",
        optional: true,
        hint: "Napiš „ano“ a od data výše se obě lišty střídají – první den tahle, druhý den ta výše, a tak dál, dokud obě platí. Prázdné = od data jen tahle.",
      },
      ...PROMO_FIELDS,
    },
  },
  popup: {
    title: "Vyskakovací okno (pop-up)",
    page: "/",
    fields: POPUP_FIELDS,
  },
  popupNext: {
    title: "Další vyskakovací okno (naplánované)",
    page: "/",
    fields: {
      from: {
        label: "Zobrazovat od",
        type: "text",
        default: "",
        optional: true,
        hint: "Datum ve tvaru 2026-10-31. Od toho dne se ukáže místo okna výše. Prázdné = nezobrazuje se.",
      },
      alternate: {
        label: "Střídat po dnech s oknem výše",
        type: "text",
        default: "",
        optional: true,
        hint: "Napiš „ano“ a od data výše se obě okna střídají – první den tohle, druhý den to výše, a tak dál, dokud obě platí. Prázdné = od data jen tohle.",
      },
      ...POPUP_FIELDS,
    },
  },
  nav: {
    title: "Menu a patička",
    page: "*",
    fields: {
      schedule: t("Menu – Rozvrh", "Rozvrh"),
      classes: t("Menu – Lekce", "Lekce"),
      pricing: t("Menu – Ceník", "Ceník"),
      massages: t("Menu – Masáže", "Masáže"),
      board: opt("Menu – Nástěnka (prázdné = skrýt z menu)", "Nástěnka"),
      about: t("Menu – O mně", "O mně"),
      contact: t("Menu – Kontakt", "Kontakt"),
      book: t("Tlačítko Rezervovat", "Rezervovat"),
      footerStudio: t("Patička – nadpis kontaktů", "Studio"),
      footerLinks: t("Patička – nadpis odkazů", "Odkazy"),
    },
  },
  homeHero: {
    title: "Úvod – hlavní část",
    page: "/",
    fields: {
      eyebrow: opt("Malý nadpis nad logem (prázdné = nezobrazovat)", ""),
      ctaPrimary: t("Hlavní tlačítko", "Rezervovat lekci"),
      ctaSecondary: t("Druhé tlačítko (nepřihlášený)", "První lekce zdarma"),
      image: img("Fotka", "/img/priroda.webp"),
      imageAlt: t("Popis fotky (pro nevidomé)", "List s kapkami rosy"),
      ...heroSlide(2),
      ...heroSlide(3),
      ...heroSlide(4),
      caption: opt("Popisek fotky", "01 / Příroda"),
    },
  },
  homeCharacter: {
    title: "Úvod – charakter značky a hodnoty",
    page: "/",
    fields: {
      eyebrow: opt("Malý nadpis", "Charakter značky"),
      headline: t("Velký nadpis", "Osm chapadel OCTOPUSH."),
      lead: optArea("Věta pod nadpisem", "Každé chapadlo je jedna věc, kterou ti pohyb dává."),
      side: optArea("Text vpravo", "Pohyb · Lidé\nPříroda · Harmonie"),
      ...value(1, "Směr", "Tvá cesta"),
      ...value(2, "Síla", "V tvém těle"),
      ...value(3, "Zdraví", "Základ všeho"),
      ...value(4, "Výživa", "Co tě pohání"),
      ...value(5, "Komunita", "Držíme spolu"),
      ...value(6, "Energie", "Na celý den"),
      ...value(7, "Rovnováha", "Tělo i mysl"),
      ...value(8, "Svoboda", "Hýbej se po svém"),
    },
  },
  homeSchedule: {
    title: "Úvod – nejbližší lekce",
    page: "/",
    fields: {
      eyebrow: opt("Malý nadpis", "Nejbližší lekce"),
      title: t("Nadpis", "Vyber si svou lekci"),
      link: t("Odkaz na rozvrh", "Celý rozvrh"),
    },
  },
  homeGallery: {
    title: "Úvod – fotogalerie",
    page: "/",
    fields: {
      image1: img("Fotka 1", "/img/pohyb.webp"),
      alt1: t("Fotka 1 – popis", "Pilates reformer ve studiu"),
      caption1: opt("Fotka 1 – popisek", "Pohyb"),
      image2: img("Fotka 2", "/img/jidlo.webp"),
      alt2: t("Fotka 2 – popis", "Salát s avokádem"),
      caption2: opt("Fotka 2 – popisek", "Lidé"),
      image3: img("Fotka 3", "/img/priroda.webp"),
      alt3: t("Fotka 3 – popis", "Příroda"),
      caption3: opt("Fotka 3 – popisek", "Příroda"),
      image4: img("Fotka 4", "/img/prostor.webp"),
      alt4: t("Fotka 4 – popis", "Pobřeží při západu slunce"),
      caption4: opt("Fotka 4 – popisek", "Harmonie"),
    },
  },
  homeTour: {
    title: "Úvod – prohlídka studia (video)",
    page: "/",
    fields: {
      eyebrow: opt("Malý nadpis", "Prohlídka studia"),
      title: t("Nadpis", "Pojď se podívat, kam přijdeš"),
      text: optArea(
        "Text vedle videa",
        "Velký sál plný světla, reformery, kettlebelly, cardio zóna i posilovna. Ať víš, kam jdeš, ještě než poprvé dorazíš.",
      ),
      video: {
        label: "Video (spustí se samo bez zvuku, až k němu návštěvník dojede)",
        type: "text", // the web's own /video/… path – a url input would refuse it
        default: "/video/prohlidka-studia.mp4",
        hint: "Adresa videa .mp4 na výšku. Prázdné = úvod bez prohlídky. Náhled se bere ze stejnojmenného .jpg.",
        optional: true,
      },
      cta: t("Tlačítko", "Vybrat si lekci"),
    },
  },
  homeSteps: {
    title: "Úvod – jak to funguje",
    page: "/",
    fields: {
      eyebrow: opt("Malý nadpis", "Jak to funguje"),
      title: t("Nadpis", "Tři kroky na podložku"),
      s1Title: t("Krok 1 – nadpis", "Zaregistruj se"),
      s1Text: ta("Krok 1 – text", "Účet máš za minutu – a první lekci od nás dostaneš zdarma."),
      s2Title: t("Krok 2 – nadpis", "Vyber lekci"),
      s2Text: ta(
        "Krok 2 – text",
        "V rozvrhu vidíš volná místa v reálném čase. Plno? Zapiš se do pořadníku – uvolněné místo ti automaticky přidělíme.",
      ),
      s3Title: t("Krok 3 – nadpis", "Plať, jak ti to sedí"),
      s3Text: ta(
        "Krok 3 – text",
        "Kredit, permanentka, členství nebo jednorázový vstup převodem. Storno zdarma do {{storno_hodin}} h před lekcí{{storno_vyjimky}}.",
      ),
      ctaPricing: t("Tlačítko ceník", "Ceník"),
      ctaClasses: t("Tlačítko lekce", "Typy lekcí"),
    },
  },
  homeNews: {
    title: "Úvod – aktuality",
    page: "/",
    fields: { eyebrow: opt("Malý nadpis", "Aktuality") },
  },
  schedule: {
    title: "Rozvrh",
    page: "/rozvrh",
    fields: {
      eyebrow: opt("Malý nadpis", "Rozvrh"),
      title: t("Nadpis", "Najdi si svou lekci."),
      intro: ta("Úvodní text", "Klikni na lekci a rezervuj. Storno zdarma v termínu, plné lekce mají pořadník."),
      empty: t("Prázdný týden", "Na tento týden zatím nejsou vypsané žádné lekce."),
    },
  },
  classes: {
    title: "Lekce",
    page: "/lekce",
    fields: {
      eyebrow: opt("Malý nadpis", "Lekce"),
      title: t("Nadpis", "Pohyb pro tělo i mysl."),
      intro: ta("Úvodní text", "Tanec, pilates, síla i regenerace. Vyber si podle nálady – nebo zkus všechno."),
    },
  },
  reviews: {
    title: "Recenze",
    page: "/recenze",
    fields: {
      eyebrow: opt("Malý nadpis", "Recenze"),
      title: t("Nadpis", "Co říkají naši lidé."),
      intro: ta("Úvodní text", "Zkušenosti klientů OCTOPUSH. Chodíš k nám? Budeme rádi za pár slov."),
      homeTitle: t("Nadpis na úvodní stránce", "Co o nás říkají"),
      googleUrl: { label: "Odkaz na hodnocení na Googlu (prázdné = profil OCTOPUSH)", type: "url", default: "https://g.page/r/CUvZHNMtZbNBEAE/review", optional: true },
      googleSummary: opt("Souhrn z Googlu (odkaz vede na mapu z Kontaktů)", "4,9 z 5 na Googlu (25 recenzí)"),
      facebookSummary: opt("Souhrn z Facebooku", "98 % doporučení na Facebooku (29 recenzí)"),
      facebookUrl: { label: "Odkaz na recenze na Facebooku", type: "url", default: "https://www.facebook.com/octopush.fit/reviews", optional: true },
    },
  },
  board: {
    title: "Nástěnka",
    page: "/nastenka",
    fields: {
      eyebrow: opt("Malý nadpis", "Nástěnka"),
      title: t("Nadpis", "Co je nového v OCTOPUSH."),
      intro: ta("Úvodní text", "Novinky ze studia – a prostor pro tvoje reakce."),
    },
  },
  massages: {
    title: "Masáže",
    page: "/masaze",
    fields: {
      eyebrow: opt("Malý nadpis", "Masáže"),
      title: t("Nadpis", "Čas jen pro tebe."),
      intro: ta("Úvodní text", "Uvolni tělo po tréninku i po dlouhém dni. Vyber si masáž a volný termín – rezervace zabere minutu."),
      paymentInfo: ta(
        "Jak se platí",
        "Masáž zaplatíš předem – kartou online hned po rezervaci, nebo převodem (platební údaje i QR kód ti ukážeme po rezervaci). Máš-li permanentku na masáže, strhne se z ní vstup.",
      ),
      noSlots: ta("Když nejsou volné termíny", "Teď nejsou vypsané žádné volné termíny. Napiš nám nebo zavolej, rádi se domluvíme."),
      bankAccount: {
        label: "Číslo účtu pro platby převodem",
        type: "text",
        default: "5072631349/0800",
        hint: "Platí pro všechny platby převodem (lekce, permanentky, kredit, masáže).",
      },
      bankHolder: t("Majitel účtu (ukáže se u platby)", "MOVE IN ZONE s.r.o."),
    },
  },
  about: {
    title: "O mně",
    page: "/o-mne",
    fields: {
      eyebrow: opt("Malý nadpis", "O mně"),
      title: t("Nadpis", "Ahoj, tady tvoje lektorka."),
      intro: rich("Úvodní text", "Každý má svou cestu. Ráda tě kus té tvojí doprovodím."),
      image: img("Moje fotka", "/img/pohyb.webp"),
      imageAlt: t("Popis fotky", "Lektorka studia OCTOPUSH"),
      caption: opt("Popisek fotky", "Lektorka & zakladatelka"),
      body: rich(
        "Příběh",
        `## Proč OCTOPUSH
Napiš sem, jak studio vzniklo a co pro tebe pohyb znamená.

## Co u mě najdeš
- tanec, který spojuje
- pilates – síla v rovnováze
- silový trénink pro běžný život

## Vzdělání a certifikace
- doplň své kurzy a certifikáty`,
      ),
      cta: t("Tlačítko", "Přijď si zacvičit"),
    },
  },
  pricing: {
    title: "Ceník",
    page: "/cenik",
    fields: {
      eyebrow: opt("Malý nadpis", "Ceník"),
      title: t("Nadpis", "Každý má svou cestu. I k ceníku."),
      intro: ta("Úvodní text", "Členství, permanentka, kredit nebo jednorázový vstup – vyber si, co sedí tvému rytmu."),
      freeEyebrow: t("Pruh „vstup zdarma“ – malý nadpis", "Vstup zdarma"),
      freeTitle: t("Pruh „vstup zdarma“ – nadpis", "První lekce je na nás."),
      freeText: ta(
        "Pruh „vstup zdarma“ – text",
        "Po registraci ti ji připíšeme na účet, platí {{platnost_zdarma}} dní. Sleduj také lekce označené „Zdarma“ v rozvrhu.",
      ),
      membershipTitle: t("Členství – nadpis", "Členství"),
      membershipText: ta("Členství – text", "Pro ty, kdo chodí pravidelně – nejvýhodnější cena za lekci. Platí se měsíčně – se závazkem na 12 měsíců výhodněji, nebo bez závazku."),
      studentTitle: t("Pro studenty – nadpis", "Pro studenty"),
      studentText: ta(
        "Pro studenty – text",
        "Studuješ? Studentské ceny si koupíš rovnou online. ISIC nebo potvrzení o studiu pak ukážeš ve studiu, nebo nahraješ jeho fotku v Můj účet → Profil.",
      ),
      passTitle: t("Permanentky – nadpis", "Permanentky"),
      passText: ta("Permanentky – text", "Balíček vstupů na lekce s platností. Běžná lekce = 1 vstup, u některých lekcí se strhne víc vstupů – vždy to najdeš u lekce."),
      creditTitle: t("Kredit – nadpis", "Kredit"),
      creditText: ta("Kredit – text", "Dobij si kredit a plať jím za lekce – kolik kreditů lekce stojí, vidíš u každé lekce. Platnost se prodlouží s každým dobitím."),
      solariumTitle: t("Solárium – nadpis", "Solárium"),
      solariumText: ta("Solárium – text", "Permanentka na minuty pro členy. Minuty ti odečteme na recepci po každém opalování."),
      massagePassTitle: t("Permanentky na masáže – nadpis", "Masáže"),
      massagePassText: ta(
        "Permanentky na masáže – text",
        "Permanentka na více masáží. Termín si rezervuješ online a při platbě zvolíš „Permanentkou“.",
      ),
      dropInTitle: t("Jednorázový vstup – nadpis", "Jednorázový vstup"),
      dropInText: ta("Jednorázový vstup – text", "Bez závazku – zaplatíš převodem nebo kreditem."),
      info1Title: t("Info 1 – nadpis", "Storno"),
      info1Text: ta(
        "Info 1 – text",
        "Zdarma nejpozději {{storno_hodin}} h před začátkem lekce{{storno_vyjimky}} – vstup/kredit se vrátí na účet. Později vstup propadá.",
      ),
      info2Title: t("Info 2 – nadpis", "Pořadník"),
      info2Text: ta("Info 2 – text", "Plná lekce? Zapiš se, a když se místo uvolní, automaticky tě přihlásíme a strhneme vstup."),
      info3Title: t("Info 3 – nadpis", "Platba"),
      info3Text: ta("Info 3 – text", "Platíš jen přes rezervační systém – kartou online nebo převodem (QR platbou). Hotovost nepřijímáme."),
    },
  },
  auth: {
    title: "Přihlášení a registrace",
    page: "/prihlaseni",
    fields: {
      image: img("Fotka vedle formuláře", "/img/pohyb.webp"),
      loginTitle: t("Přihlášení – nadpis", "Vítej zpět."),
      registerTitle: t("Registrace – nadpis", "Začni svou cestu."),
      registerText: t("Registrace – podtitul", "Po registraci máš první lekci zdarma."),
    },
  },
  terms: {
    title: "Obchodní podmínky",
    page: "/obchodni-podminky",
    fields: {
      body: rich(
        "Text",
        `## 1. Provozovatel
{{firma}}, IČO {{ico}}, {{adresa}}, e-mail {{email}}.

## 2. Rezervace lekcí
- Rezervace probíhá online přes klientský účet: {{rezervace_okno}} (s aktivním členstvím {{rezervace_okno_clenove}}).
- Lekci lze zaplatit kreditem, permanentkou, členstvím, vstupem zdarma nebo jednorázově převodem.
- Jednorázový vstup je rezervovaný až po zaplacení. Neuhrazená platba kartou se uvolní po {{platba_minut}} minutách. Převodem je nutné zaplatit do {{prevod_hodin}} hodin; když platba nedorazí včas, rezervace se zruší (nejpozději {{prevod_pred_lekci}} hodiny před lekcí). Ranní lekci (začátek před {{ranni_lekce_do}}:00) lze od {{ranni_prevod_do}}:00 předchozího dne zaplatit jen kartou.
- U některých lekcí (např. Reformer) držíme místo pro klienty bez členství; členové ho mohou obsadit až v čase uvedeném u lekce (zpravidla týden předem).

## 3. Storno podmínky
- Rezervaci lze bezplatně zrušit nejpozději {{storno_hodin}} hodin před začátkem lekce{{storno_vyjimky}}; vstup nebo kredit se vrací na účet.
- Při pozdějším zrušení nebo neúčasti vstup propadá.
- Členství nemá omezený počet lekcí, proto se pozdní zrušení a neúčast u členů počítají jako prohřešek. Po {{prohresky}} prohřešcích za {{prohresky_dni}} dní se přihlašování na nové lekce pozastaví na {{pauza_dni}} dní; na již rezervované lekce lze chodit. Před pauzou přijde upozornění e-mailem.
- Zruší-li lekci studio, vstup se vrací vždy. Zaplacený jednorázový vstup i doplatek se vrací ve formě kreditu ve výši zaplacené částky. Platba, která dorazí až po zrušení rezervace, se také připíše jako kredit.
- Při uvolnění místa je automaticky přihlášen klient z pořadníku a je mu stržen vstup.

## 4. Kredit, permanentky a členství
- Kredit je nepřenosný. Má-li omezenou platnost (uvedenou v ceníku u dobití), každé dobití ji prodlouží pro celý zůstatek a kredit vrácený za zrušenou lekci platí nejméně 60 dní. 1 kredit odpovídá ceně uvedené u lekce.
- Permanentky platí po dobu uvedenou v ceníku od data nákupu.
- Členství se závazkem se uzavírá na dobu určitou 12 měsíců a platí se 12 měsíčními platbami ve výši uvedené v ceníku. Cena členství platí za podmínky, že klient uhradí všech 12 plateb.
- Závazek na 12 měsíců klient potvrzuje při nákupu členství (zaškrtnutím souhlasu na webu nebo podpisem na recepci).
- Členství se závazkem nelze během 12 měsíců jednostranně zrušit. Předčasné ukončení je možné jen po dohodě se studiem.
- Členství bez závazku se platí měsíčně ve výši uvedené v ceníku. Klient ho může kdykoli ukončit v Můj účet (nebo na recepci) ke konci posledního zaplaceného měsíce; zaplacené měsíce se nevracejí.
- Členství s lekcemi v ceně (např. Členství Reformer) zahrnuje uvedený počet lekcí daného typu za kalendářní měsíc bez doplatku a přednostní rezervaci těchto lekcí. Nevyčerpané lekce se do dalšího měsíce nepřevádějí; lekce zrušená po lhůtě pro storno zdarma se počítá jako vyčerpaná. Počet těchto členství může být omezený.
- Na členství s lekcemi v ceně lze přejít v Můj účet od následujícího nezaplaceného měsíce, nejdříve ode dne, kdy je v prodeji. Doba závazku se tím nemění.
- Ceny lekcí a doplatků se řídí ceníkem platným v den lekce – i u členství a permanentek koupených dříve. Zaváděcí ceny platí do data uvedeného v ceníku.
- Produkty z ceníku na další rok mohou být v předprodeji: koupit je lze dříve, platit začínají až dnem uvedeným v ceníku (např. 1. 1.). U členství je platbou při nákupu uhrazen první měsíc.
- Členství v účtu klienta spravuje studio – o změnu požádej na recepci.
- Zmražení členství (od 1. 1. 2027): člen se závazkem si může 2× za kalendářní rok v Můj účet zmrazit členství na týden (7 dní po sobě) – kvůli dovolené, nemoci nebo z jiného důvodu – nejdříve od následujícího dne. Platba za měsíc, do kterého týden spadá, se sníží poměrně podle dní v tom měsíci (měsíční platba ÷ počet dní měsíce × dny zmražení). Je-li platba za ten měsíc už uhrazená, sleva se odečte z nejbližší další platby. Během zmražení se klient na lekce přihlásit nemůže; rezervace na tyto dny se při zmražení zruší a vstupy, kredity i doplatky se vrátí. Zmražení lze zrušit do jeho začátku; byla-li snížená platba už uhrazená, vznikne doplatek. Počet lekcí v ceně členství (např. Členství Reformer) se v měsíci se zmražením nemění.
- Dárek za včasnou rezervaci: kdo si do 30. 11. 2026 sjednal nové členství se závazkem s počátkem od 1. 11. 2026 do 1. 1. 2027 (i v předprodeji na rok 2027, včetně Členství Reformer), dostane 4 vstupy na Reformer fusion bez doplatku, platné od 1. 1. do 31. 12. 2027, a v prosinci navíc dárek od Fitness Ježíška. Členství sjednaná od 1. 12. 2026 se dárku netýkají, stejně jako členství s dřívějším počátkem nebo s počátkem až po 1. 1. 2027. Nevyužité vstupy propadají.

## 5. Platby
Platby přijímáme pouze bezhotovostně přes rezervační systém na webu – kartou online nebo převodem (QR platbou). Hotovost nepřijímáme. Online platby zpracovává Stripe Payments Europe, Ltd. Ceny jsou uvedeny v Kč včetně DPH (je-li provozovatel plátcem).

## 6. Odstoupení od smlouvy
Spotřebitel bere na vědomí, že dle § 1837 písm. j) občanského zákoníku nelze odstoupit od smlouvy o využití volného času, je-li plněno v určeném termínu. U permanentek a kreditu lze odstoupit do 14 dnů od nákupu, pokud nebyly čerpány.

## 7. Zdraví a bezpečnost
- Klient se lekcí účastní dobrovolně a na vlastní odpovědnost. Rezervací potvrzuje, že jeho zdravotní stav mu účast na zvolené lekci dovoluje.
- Posouzení vlastního zdravotního stavu je odpovědností klienta. Má-li klient zdravotní potíže, je po úrazu či operaci, je těhotný nebo si není jistý, zda je pro něj cvičení vhodné, je povinen se před účastí poradit s lékařem.
- Klient je povinen před lekcí upozornit lektora na veškerá zdravotní omezení, úrazy, těhotenství a užívané léky, které mohou mít vliv na cvičení. Lektor není lékař ani fyzioterapeut a zdravotní stav klienta neposuzuje.
- Klient je povinen řídit se pokyny lektora, cvičit v mezích svých možností, cvik přerušit při bolesti či nevolnosti a neprodleně to lektorovi oznámit. Klient nesmí cvičit pod vlivem alkoholu, drog nebo léků snižujících pozornost.
- Klient je povinen používat vybavení studia (včetně reformerů) jen podle pokynů lektora a vzniklou závadu ihned nahlásit.
- Studio ani lektor neodpovídají za újmu, která vznikne tím, že klient zamlčel zdravotní omezení, nerespektoval pokyny lektora, cvičil nad rámec svých možností nebo porušil tyto podmínky či provozní řád. Za újmu způsobenou vlastním jednáním klienta odpovídá klient; za škodu, kterou klient úmyslně nebo z nedbalosti způsobí na vybavení studia nebo jiným osobám, odpovídá v plném rozsahu.
- Lektor může klienta z lekce vyloučit nebo mu účast nedoporučit, pokud jeho stav či chování ohrožuje jeho samotného nebo ostatní. Vstup se v takovém případě nevrací.
- Studio neodpovídá za odložené věci, cennosti a peníze, které nebyly předány do úschovy.
- Tato ustanovení nevylučují odpovědnost studia v případech, kdy ji podle zákona vyloučit nelze.`,
      ),
    },
  },
  privacy: {
    title: "Ochrana osobních údajů",
    page: "/ochrana-osobnich-udaju",
    fields: {
      body: rich(
        "Text",
        `## Správce
{{firma}}, IČO {{ico}}, kontakt {{email}}.

## Jaké údaje zpracováváme a proč
- Jméno, e-mail, telefon – vedení klientského účtu a rezervací (plnění smlouvy).
- Historie rezervací a plateb – plnění smlouvy a zákonné účetní povinnosti.
- E-mail a telefon pro novinky (newsletter, SMS, WhatsApp) – pouze se souhlasem, který lze kdykoliv odvolat v profilu nebo odkazem ve zprávě.
- Datum narození a svátek – nepovinné, vyplňujete je sami v profilu, abychom vám mohli popřát. Kdykoliv je můžete v profilu smazat.
- Přezdívka a profilová fotka (nebo zvolený avatar) – nepovinné, slouží k zobrazení u vašich reakcí na nástěnce, kde je uvidí její návštěvníci, a k tomu, aby vás recepce poznala. Kdykoliv je můžete v profilu změnit nebo odstranit.
- Reakce na nástěnce – zobrazují se ostatním návštěvníkům nástěnky spolu s přezdívkou (případně křestním jménem) a profilovkou. Svou reakci můžete kdykoliv smazat.
- Jméno kamarádky, kterou přivedete na lekci (+1) – jen pro evidenci rezervace; jméno nám předáváte se souhlasem dotyčné osoby.

## Příjemci
Poskytovatel hostingu a databáze, banka (platby převodem), platební brána Stripe (platby kartou), Cloudflare (ochrana formulářů před roboty), služby pro odesílání e-mailů, SMS a WhatsApp zpráv. Údaje neprodáváme.

## Doba uložení
Po dobu trvání účtu, účetní doklady po dobu stanovenou zákonem.

## Cookies
Web používá jen technicky nezbytné a funkční cookies a úložiště prohlížeče, ke kterým není potřeba souhlas: cookie pro přihlášení ke klientskému účtu, zapamatování zavřené informační lišty, vyskakovacího okna a nabídky upozornění (aby se znovu nezobrazovaly) a ochranu registračního formuláře před roboty (Cloudflare Turnstile). Platba kartou probíhá na zabezpečené stránce Stripe, která používá vlastní nezbytné cookies. Videa se přehrávají v režimu bez sledování (YouTube nocookie, Vimeo „Do Not Track“). Analytické ani marketingové cookies nepoužíváme.

## Vaše práva
Máte právo na přístup, opravu, výmaz, omezení zpracování, přenositelnost a vznesení námitky, a právo podat stížnost u ÚOOÚ. Žádosti posílejte na {{email}}.`,
      ),
    },
  },
  passCard: {
    title: "Pošli to dál – stránka z QR kartičky",
    page: "/admin/karticky",
    fields: {
      title: t("Nadpis – kartička s oběma místy", "Máš u nás 1+1 vstup zdarma"),
      intro: t("Podnadpis – kartička s oběma místy", "Jeden pro tebe, druhý pro kamarádku. Zaregistruj se a hned si vyber lekci."),
      titleOne: t("Nadpis – zbývá jen místo pro kamarádku", "Máš u nás vstup zdarma"),
      introOne: t("Podnadpis – zbývá jen místo pro kamarádku", "Zaregistruj se a hned si vyber lekci."),
      video: {
        label: "Video s chobotničkou (spustí se samo, bez zvuku)",
        type: "text", // the web's own /video/… path – a url input would refuse it
        default: "/video/posli-to-dal.mp4",
        hint: "Adresa videa .mp4. Prázdné = stránka bez videa. Náhled se bere ze stejnojmenného .jpg.",
        optional: true,
      },
      about: ta(
        "O studiu (pod nadpisem, pak adresa a odkaz na lekce)",
        "OCTOPUSH je rodinné fitness studio v Ostravě se širokým výběrem skupinových lekcí. Přátelská parta, malé skupiny a nikdo se tu s nikým nesrovnává.",
      ),
    },
  },
  notFound: {
    title: "Stránka nenalezena (404)",
    page: "*",
    fields: { title: t("Nadpis", "Tahle cesta nikam nevede."), button: t("Tlačítko", "Zpět na úvod") },
  },
} satisfies Record<string, SectionDef>;

export type SectionId = keyof typeof SECTIONS;
export type ContentKey = {
  [S in SectionId]: `${S}.${Extract<keyof (typeof SECTIONS)[S]["fields"], string>}`;
}[SectionId];

export function fieldDef(key: string): FieldDef | undefined {
  const [section, field] = key.split(".");
  return (SECTIONS as Record<string, SectionDef>)[section]?.fields[field];
}
