/**
 * Ready-made lessons the studio may add later. Admin → Lekce creates one as
 * inactive (its page is prepared but hidden) – switching it to "Aktivní"
 * publishes the page, adds it to the sitemap and lets it into the schedule.
 */
export type LessonTemplate = {
  name: string;
  slug: string;
  description: string;
  keywords: string;
  level?: string;
  durationMin?: number;
  /** Max. number of people (default from the database otherwise) */
  capacity?: number;
  /** Shown to the admin – brand names need a licence before they go public. */
  note?: string;
};

export const LESSON_TEMPLATES: LessonTemplate[] = [
  {
    name: "Zumba fitness",
    slug: "zumba-fitness",
    description:
      "Zumba je párty, na které se mimochodem pořádně zapotíš. Latino a světové rytmy, kroky, které chytíš za pár minut, a parta, se kterou je radost se hýbat. Nikdo nekouká, jestli máš krok správně – počítá se, že se usmíváš. Odcházíš s čistou hlavou, plná energie a s pocitem, že jsi dneska udělala něco jen pro sebe.",
    keywords: "zumba Ostrava, zumba fitness, taneční fitness, tanec, taneční lekce, cvičení pro ženy",
    note: "Název Zumba smí používat jen lektor/ka s licencí ZIN.",
  },
  {
    name: "Zumba Toning",
    slug: "zumba-toning",
    description:
      "Zumba Toning je Zumba s lehkými činkami v rukou. Tanec drží tep nahoře a malá zátěž k tomu přidá práci pro paže, ramena, střed těla i nohy. Pořád je to párty – jen si druhý den o něco víc všimneš svých rukou. 💪",
    keywords: "zumba toning Ostrava, zumba s činkami, taneční posilování, zumba, zpevnění postavy",
    durationMin: 45,
    note: "Zumba Toning smí vést jen lektor/ka s licencí ZIN.",
  },
  {
    name: "Strong Nation",
    slug: "strong-nation",
    description:
      "STRONG Nation není tanec, ale intervalový trénink (HIIT), ve kterém hudba nehraje jen do počtu. Skladby jsou složené přesně na jednotlivé cviky, takže tě beat potáhne do dřepu, výpadu i sprintu právě ve chvíli, kdy by ses jinak vzdala. Odcházíš zpocená, hrdá na sebe a s pocitem, že zvládneš víc, než sis myslela.",
    keywords: "Strong Nation Ostrava, STRONG by Zumba, HIIT Ostrava, intervalový trénink, kondiční trénink",
    level: "Mírně pokročilí",
    note: "STRONG Nation® je chráněná značka – jen s licencí instruktora.",
  },
  {
    name: "Reformer fusion",
    slug: "reformer-fusion",
    description:
      "Reformer vypadá jako mučidlo, ale odcházíš z něj jako znovuzrozená. Pružiny a pojízdný vozík kladou odpor po celou dobu pohybu, takže pracují i hluboké svaly, na které se jinak těžko dostaneš. V malé skupince lektorka vidí každý tvůj pohyb a opraví ho dřív, než si na chybu zvykneš. A pokaždé je to trochu jiné – overball, pilates box nebo jumpboard. Přijď si srovnat a posílit osobnost… nebo osobu? Doporučujeme protiskluzové ponožky – když je nemáš, koupíš si je u nás na recepci. 🧦",
    keywords: "reformer Ostrava, pilates reformer Ostrava, reformer pilates, pilates, zpevnění středu těla",
    durationMin: 55,
  },
  {
    name: "Zdravé tělo | silový trénink",
    slug: "zdrave-telo-silovy-trenink",
    description:
      "Zdravé tělo je posilování pro skutečný život – aby nákup, děti, schody i zahrada šly samy. A vybavené jsme jako velká posilovna: posilovací klec s kladkami, olympijské osy, kettlebelly, činky, GHD, žebřiny a hrazdy, expandery, zátěžové míče, slam bally i medicinbaly. Na kondici čeká veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped. Lektorka ti pohlídá techniku a náročnost si upravíš podle sebe – a když se odvážíš, mrkneme se spolu i na stojku. 🤸‍♀️ Odcházíš silnější, než jsi přišla.",
    keywords: "posilování Ostrava, silový trénink pro ženy, fitko pro ženy, posilování pro začátečníky, zdravá záda",
  },
  {
    name: "Zdravé tělo | cardio trénink",
    slug: "zdrave-telo-cardio-trenink",
    description:
      "Zdravé tělo cardio je kondiční trénink pro srdce, plíce i dobrou náladu. V intervalech se střídá veslo, SkiErg, BikeErg, airbike, běžecký pás, eliptický trenažér i rotoped, k tomu slam bally, medicinbaly a kettlebelly – nuda tu nemá šanci. Pořádně se zadýcháš a vždycky přijde chvilka na vydechnutí. Odcházíš s červenými tvářemi a čistou hlavou.",
    keywords: "cardio Ostrava, kardio trénink, spalování tuků, kondiční cvičení, cvičení pro ženy",
  },
  {
    name: "Individuální trénink",
    slug: "individualni-trenink",
    description:
      "Individuální trénink je hodina, kdy se lektorka věnuje jen tobě. Řekneš nám, kam chceš dojít – zpevnit se, zesílit, posílit záda nebo se vrátit po pauze – a lektorka ti postaví plán přesně na míru. Hlídá techniku, přidá, když máš na víc, a ubere, když je potřeba. Rychlejší pokrok a jistota, že cvičíš správně.",
    keywords: "osobní trenérka Ostrava, osobní trenér Ostrava, individuální trénink, trénink na míru",
  },
  {
    name: "BODYPUMP",
    slug: "bodypump",
    description:
      "Posilování s činkou na hudbu podle programu LES MILLS. Hodně opakování s menší zátěží zpevní celé tělo a zlepší vytrvalost. Váhu si nastavuješ sama podle sebe.",
    keywords: "Les Mills Ostrava, lesmills, bodypump, body pump, posilování s činkou, skupinové posilování",
    level: "Pro všechny",
    note: "LES MILLS a BODYPUMP jsou chráněné značky – jen s licencí Les Mills.",
  },
  {
    name: "Pilates",
    slug: "pilates",
    description:
      "Kontrolovaný pohyb, dech a hluboký střed těla. Pilates posílí břicho a záda, zlepší držení těla a uleví od bolesti. Vhodné i pro začátečnice.",
    keywords: "pilates Ostrava, pilates pro začátečníky, zdravá záda, zpevnění středu těla",
    durationMin: 55,
  },
  {
    name: "Barre",
    slug: "barre",
    description:
      "Barre není balet. Je to chytré posilování inspirované baletní technikou, pilates a zdravotním cvičením s prvky DNS – metody českého profesora Pavla Koláře. Cvičíš u tyče se zátěžovými míčky, gumičkou i jógovými bločky: drobné přesné pohyby, hodně opakování a svaly, o kterých jsi ani nevěděla, že je máš. Zpevníš hýždě, stehna i bříško, narovnáš záda a odcházíš, jako bys povyrostla. Tutu ani baletní průprava potřeba nejsou.",
    keywords: "barre Ostrava, barre workout, balet fitness, tvarování postavy",
    durationMin: 55,
  },
  {
    name: "Piloxing SSP",
    slug: "piloxing-ssp",
    description:
      "Původní Piloxing: spojení pilates, boxu a tance v jedné intervalové lekci. Rychlé boxerské kombinace střídá pilates pro pevný střed těla a taneční pasáže. Spálíš, zpevníš a vybiješ se – na boso a bez zkušeností.",
    keywords: "piloxing Ostrava, piloxing SSP, pilates a box, box fitness, kardio pro ženy",
    note: "Piloxing je chráněná značka – jen s licencí instruktora pro daný program.",
  },
  {
    name: "Piloxing Barre",
    slug: "piloxing-barre",
    description:
      "Piloxing u baletní tyče: pilates, balet a prvky boxu v plynulé lekci. Drobné přesné pohyby a výdrže tvarují nohy, hýždě a střed těla, zlepšují držení i rovnováhu. Nízká zátěž kloubů, pořádný efekt.",
    keywords: "piloxing barre Ostrava, barre Ostrava, balet fitness, pilates u tyče, tvarování postavy",
    durationMin: 55,
    note: "Piloxing je chráněná značka – jen s licencí instruktora pro daný program.",
  },
  {
    name: "Piloxing Knockout",
    slug: "piloxing-knockout",
    description:
      "Nejintenzivnější Piloxing: intervaly boxu, plyometrie a funkčního posilování – často s lehkými rukavicemi se zátěží. Vysoký tep, síla a kondice, u které se opravdu vybiješ.",
    keywords: "piloxing knockout Ostrava, box fitness Ostrava, HIIT, intervalový trénink, kickbox fitness",
    level: "Mírně pokročilí",
    note: "Piloxing je chráněná značka – jen s licencí instruktora pro daný program.",
  },
  {
    name: "DeepWork",
    slug: "deepwork",
    description:
      "DeepWork je funkční trénink postavený na principu jin a jang – napětí a uvolnění, síla a klid. Lekce plyne v energetických fázích: rozehřeje tě, pak přijde náročný vrchol, kde zapojíš celé tělo i kondici, a nakonec se zklidníš a vydechneš. Cvičí se jen s vlastním tělem a tempo si řídíš sama. Odcházíš unavená tak akorát a v hlavě úplně čistá.",
    keywords: "DeepWork Ostrava, deep work trénink, funkční trénink, kondiční trénink, cvičení vlastní vahou",
    durationMin: 50,
    note: "DeepWORK® je chráněná značka – jen s licencí instruktora.",
  },
  {
    name: "DNS",
    slug: "dns",
    description:
      "Cvičení podle Dynamické neuromuskulární stabilizace (DNS) prof. Koláře. Pracujeme s dechem, hlubokým stabilizačním systémem a polohami z vývoje dítěte. Pomáhá při bolestech zad, zlepšuje držení těla a je skvělým základem pro jakýkoli další pohyb.",
    keywords: "DNS Ostrava, dynamická neuromuskulární stabilizace, cvičení na záda, stabilizace páteře, zdravá záda",
    durationMin: 55,
    note: "Pojem DNS / DNS Exercise používejte jen s certifikací (Prague School of Rehabilitation).",
  },
  {
    name: "BodyWork",
    slug: "bodywork",
    description:
      "Celotělová lekce, která spojuje zpevnění, mobilitu a protažení. Posílíš hluboké svaly, uvolníš ztuhlá místa a odejdeš s lehkým a vzpřímeným tělem. Vhodné pro všechny úrovně i jako doplněk k intenzivnějším tréninkům.",
    keywords: "bodywork Ostrava, zpevnění a protažení, mobilita, cvičení pro ženy, zdravé tělo",
  },
  {
    name: "BOSU",
    slug: "bosu",
    description:
      "BOSU je půlka míče, která tě naučí stát pevně na nohou. Na nestabilní ploše se zapne každý malý sval, který tě drží v rovnováze – od kotníků až po střed těla. Střídáme kardio a posilování, takže se zapotíš, zpevníš a k tomu získáš jistotu v každém kroku. Žádný strach: když ztratíš balanc, je to jen pár centimetrů a hodně smíchu.",
    keywords: "bosu Ostrava, balanční trénink, stabilita, kruhový trénink",
  },
  {
    name: "TRX",
    slug: "trx",
    description:
      "Posilování s vlastní vahou v závěsném systému TRX. Obtížnost si měníš jen úhlem těla, takže trénink sedí začátečnicím i pokročilým.",
    keywords: "TRX Ostrava, závěsný trénink, posilování vlastní vahou, funkční trénink",
    durationMin: 50,
  },
  {
    name: "HYROX trénink",
    slug: "hyrox",
    description:
      "Příprava na závody HYROX i pro radost z kondice: běh, veslo, sáňky, výpady, wall-balls. Funkční trénink, který tě posune – ať závodit chceš, nebo ne.",
    keywords: "hyrox Ostrava, hyrox trénink, funkční trénink, kondiční trénink",
    level: "Mírně pokročilí",
    note: "HYROX je chráněná značka – „HYROX trénink“ jen jako příprava, oficiální „HYROX Training Club“ vyžaduje partnerství.",
  },
  {
    name: "Cross trénink",
    slug: "cross-trenink",
    description:
      "Vysoce intenzivní funkční trénink: vzpírání, gymnastické prvky a kondice v krátkých blocích. Cvičení se přizpůsobí tvé úrovni.",
    keywords: "cross trénink Ostrava, crossfit, funkční trénink, HIIT",
    level: "Mírně pokročilí",
    note: "Název CrossFit smí používat jen oficiální afiliace – proto „Cross trénink“.",
  },
  {
    name: "Kettlebell",
    slug: "kettlebell",
    description:
      "Silový a kondiční trénink s kettlebellem – švihy, dřepy, tlaky a přenosy. Posílíš celé tělo, hlavně zadek, záda a střed těla, a zároveň zapracuješ na kondici. Lektorka hlídá správnou techniku, váhu si zvolíš podle sebe, takže lekce sedí začátečnicím i pokročilým.",
    keywords: "kettlebell Ostrava, kettlebell trénink, silový trénink, posilování pro ženy, funkční trénink, kondiční trénink",
  },
  {
    name: "Fitness brunch",
    slug: "fitness-brunch",
    description:
      "Víkendové dopoledne pro tělo i duši. Nejdřív si spolu pořádně zacvičíme, pak si sedneme ke zdravé snídani, kterou pro vás připravíme přímo ve studiu – čerstvé dobroty, matcha, výběrová káva a ten skvělý pocit po pohybu. Ideální pro sebe i s kamarádkou. Jen 8 míst, rezervuj si předem.",
    keywords: "fitness brunch Ostrava, cvičení a snídaně, zdravá snídaně, matcha, brunch Ostrava, víkendové cvičení, cvičení s kamarádkou, akce pro ženy",
    durationMin: 120,
    capacity: 8,
    note: "Doporučení: jednorázově 390 Kč, pro dva 690 Kč, členové doplatek 150 Kč (jen suroviny), permanentka 1 vstup + doplatek 150 Kč, úvodní vstup zdarma neplatí.",
  },
  {
    name: "Tabata",
    slug: "tabata",
    description:
      "Intervalový trénink 20 sekund naplno, 10 sekund pauza. Krátké, intenzivní a velmi účinné na spalování i kondici.",
    keywords: "tabata Ostrava, HIIT, intervalový trénink, spalování tuků",
    durationMin: 45,
  },
  {
    name: "Jóga",
    slug: "joga",
    description:
      "Protažení, dech a klid v hlavě. Jóga zlepší pohyblivost a držení těla a pomůže odplavit stres. Pro začátečníky i pokročilé.",
    keywords: "jóga Ostrava, yoga Ostrava, joga, jóga pro začátečníky, protažení",
  },
  {
    name: "Taneční lekce",
    slug: "tanecni-lekce",
    description: "Energie a radost z pohybu. Choreografie pro všechny, bez nutnosti tanečních zkušeností.",
    keywords: "tanec Ostrava, taneční lekce, taneční kurz pro dospělé, taneční fitness",
  },
  {
    name: "Silový trénink",
    slug: "silovy-trenink",
    description:
      "Posilování s činkami, kettlebelly a vlastní vahou v malé skupině. Síla, pevné tělo a sebevědomí – s dohledem na správnou techniku.",
    keywords: "posilování Ostrava, fitko pro ženy, silový trénink, posilování pro ženy, kettlebell",
  },
  {
    name: "Zdravá záda",
    slug: "zdrava-zada",
    description:
      "Klidná lekce pro pevný střed těla, uvolněnou šíji a záda bez bolesti. Ideální při sedavé práci i jako doplněk k jinému tréninku.",
    keywords: "zdravá záda Ostrava, cvičení na záda, bolest zad, protažení",
    durationMin: 50,
  },
];

/** "Zdravé tělo | silový trénink" → "zdravetelosilovytrenink" – names match however they're spelled. */
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** The draft for an existing lesson – same web address or the same name. */
export const templateFor = (ct: { slug: string; name: string }) =>
  LESSON_TEMPLATES.find((t) => t.slug === ct.slug || key(t.name) === key(ct.name));
