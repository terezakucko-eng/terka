import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  customType,
  primaryKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ enums */

export const userRole = pgEnum("user_role", ["client", "instructor", "admin"]);

export const productKind = pgEnum("product_kind", [
  "credit_pack", // kredit – dobíjení peněženky
  "pass", // permanentka na N vstupů s platností
  "membership", // členství – měsíční (neomezené nebo s týdenním limitem)
  "solarium", // minuty solária (odečítá recepce)
  "massage_pass", // permanentka na masáže (N vstupů)
]);

export const entitlementKind = pgEnum("entitlement_kind", [
  "pass",
  "membership",
  "free", // vstupy zdarma (uvítací, dárek od studia…)
  "solarium", // minuty solária – entriesTotal/entriesUsed jsou minuty
  "massage_pass", // vstupy na masáže
]);

export const entitlementStatus = pgEnum("entitlement_status", [
  "active",
  "cancelled",
]);

export const sessionStatus = pgEnum("session_status", [
  "scheduled",
  "cancelled",
]);

export const bookingStatus = pgEnum("booking_status", [
  "pending_payment", // jednorázový vstup čeká na zaplacení
  "confirmed",
  "waitlist",
  "cancelled",
  "attended",
  "no_show",
]);

export const bookingMethod = pgEnum("booking_method", [
  "credits",
  "pass",
  "membership",
  "free", // vstup zdarma z oprávnění
  "drop_in", // jednorázový vstup zaplacený online
  "free_class", // lekce, která je zdarma pro všechny
  "admin", // přidáno recepcí bez strhnutí
]);

export const orderStatus = pgEnum("order_status", [
  "pending",
  "paid",
  "cancelled",
  "expired",
  "refunded",
]);

export const orderKind = pgEnum("order_kind", [
  "product",
  "drop_in",
  "renewal",
  "surcharge", // doplatek za lekci – členství / permanentka (bookingId)
  "massage", // platba masáže kartou (massageBookingId)
  "membership_fee", // měsíční členský příspěvek (period)
  "voucher", // dárkový poukaz (vouchers.orderId)
]);

export const voucherKind = pgEnum("voucher_kind", [
  "product", // položka z ceníku (permanentka, kredit, masáže…)
  "amount", // na částku – po uplatnění kredit
]);

export const creditReason = pgEnum("credit_reason", [
  "purchase",
  "booking",
  "refund",
  "admin",
  "bonus",
  "expired", // propadlý kredit po uplynutí platnosti
]);

export const channel = pgEnum("channel", ["email", "sms", "whatsapp"]);

export const campaignStatus = pgEnum("campaign_status", [
  "draft",
  "sending",
  "sent",
]);

export const messageStatus = pgEnum("message_status", [
  "queued",
  "sent",
  "failed",
]);

/* ----------------------------------------------------------------- tables */

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("client"),
  creditBalance: integer("credit_balance").notNull().default(0),
  /** Kdy zůstatek kreditu propadne (null = nepropadá) */
  creditExpiresAt: timestamp("credit_expires_at", { withTimezone: true }),
  /** Kdy jsme klientovi napsali, že kredit brzy propadne */
  creditExpiryWarnedAt: timestamp("credit_expiry_warned_at", { withTimezone: true }),
  /** Klient si uložil členskou kartu do mobilu, nebo výzvu odmítl – výzva v účtu se už neukazuje. */
  cardPromptAt: timestamp("card_prompt_at", { withTimezone: true }),
  /** Klient prošel (nebo přeskočil) úvodního průvodce v účtu. */
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
  /** Kdy si klient uložil členskou kartu do mobilu (obrázek). */
  cardSavedAt: timestamp("card_saved_at", { withTimezone: true }),
  /** Kdy klient poprvé otevřel web jako aplikaci z plochy telefonu. */
  appInstalledAt: timestamp("app_installed_at", { withTimezone: true }),
  /** souhlas s newsletterem (e-mail) */
  marketingConsent: boolean("marketing_consent").notNull().default(false),
  smsConsent: boolean("sms_consent").notNull().default(false),
  whatsappConsent: boolean("whatsapp_consent").notNull().default(false),
  /** Chce e-mailem připomínku lekce/masáže 3 hodiny předem */
  remindersOptIn: boolean("reminders_opt_in").notNull().default(false),
  /** Potvrzení vlastních rezervací a odhlášení e-mailem (klient si je může vypnout). */
  bookingEmails: boolean("booking_emails").notNull().default(true),
  /** pro odhlašovací odkaz v newsletteru/SMS bez přihlášení */
  unsubscribeToken: text("unsubscribe_token")
    .notNull()
    .unique()
    .default(sql`replace(gen_random_uuid()::text, '-', '')`),
  /** tajná adresa osobního kalendáře (odběr rezervací v mobilu) */
  calendarToken: text("calendar_token")
    .notNull()
    .unique()
    .default(sql`replace(gen_random_uuid()::text, '-', '')`),
  /** kód osobní pozvánky pro kamarádky (octopush.fit/pozvanka/…) */
  referralCode: text("referral_code")
    .notNull()
    .unique()
    .default(sql`substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)`),
  /** převzato ze starého systému – účet čeká na nastavení hesla */
  importedAt: timestamp("imported_at", { withTimezone: true }),
  adminNote: text("admin_note"),
  /** Profilovka: "/media/….webp" (fotka) nebo "emoji:🐙" (vybraný avatar); null = iniciály */
  avatar: text("avatar"),
  /** Přezdívka – zobrazuje se na nástěnce místo jména */
  nickname: text("nickname"),
  /** Datum narození "YYYY-MM-DD" */
  birthDate: text("birth_date"),
  /** Ověřený student (ISIC / potvrzení o studiu) do "YYYY-MM-DD" včetně – smí kupovat studentské položky; null = ne */
  studentUntil: text("student_until"),
  /** Svátek "MM-DD" */
  nameDay: text("name_day"),
  /** Rok, kdy klient dostal přání (a dárek) k narozeninám – posílá se jednou ročně */
  birthdayGreetedYear: integer("birthday_greeted_year"),
  /** Rok, kdy klient dostal přání k svátku */
  nameDayGreetedYear: integer("name_day_greeted_year"),
  /** Kdy odešel e-mail „Chybíš nám“ – další až po dalším návratu a nové pauze */
  winbackSentAt: timestamp("winback_sent_at", { withTimezone: true }),
  /** Kdy klient potvrdil, že mu zdravotní stav cvičení dovoluje */
  healthConfirmedAt: timestamp("health_confirmed_at", { withTimezone: true }),
  /** Pauza v přihlašování za opakované pozdní odhlášení/nepříchod (členství) */
  bookingPausedUntil: timestamp("booking_paused_until", { withTimezone: true }),
  /** Prohřešky se počítají až od tohoto okamžiku (po pauze nebo odpuštění) */
  strikesResetAt: timestamp("strikes_reset_at", { withTimezone: true }),
  stripeCustomerId: text("stripe_customer_id"),
  /** Klient si smazal účet – osobní údaje jsou anonymizované, platby zůstávají kvůli účetnictví. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const passwordResets = pgTable("password_resets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const instructors = pgTable("instructors", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  bio: text("bio").notNull().default(""),
  specialties: text("specialties").notNull().default(""),
  photoUrl: text("photo_url"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const classTypes = pgTable("class_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull().default(""),
  /** Co klientce lekce dá – jeden přínos na řádek; ukazuje se pod popisem na stránce Lekce i na stránce lekce */
  benefits: text("benefits").notNull().default(""),
  /** „Víš, že…?“ – zajímavosti (čísla ze studií, historky zakladatelů), jedna na řádek, zdroj za „ | “; jen na stránce lekce */
  funFacts: text("fun_facts").notNull().default(""),
  durationMin: integer("duration_min").notNull().default(60),
  creditCost: integer("credit_cost").notNull().default(1),
  /** Cena jednorázového vstupu v haléřích; null = nelze koupit jednorázově. */
  dropInPrice: integer("drop_in_price"),
  capacity: integer("capacity").notNull().default(12),
  color: text("color").notNull().default("#7F40FF"),
  imageUrl: text("image_url"),
  /** Odkaz na videoukázku (YouTube / Vimeo) */
  videoUrl: text("video_url"),
  level: text("level").notNull().default("Pro všechny"),
  /** Doplatek pro členy za lekci (haléře); null = bez doplatku */
  memberSurcharge: integer("member_surcharge"),
  /** Od kterého dne se doplatek účtuje ("YYYY-MM-DD"); null = hned */
  memberSurchargeFrom: text("member_surcharge_from"),
  /** Další výše doplatku pro členy (haléře) – platí od `memberSurchargeNextFrom` (nový ceník, např. 2027) */
  memberSurchargeNext: integer("member_surcharge_next"),
  memberSurchargeNextFrom: text("member_surcharge_next_from"),
  /** Nový ceník lekce od `memberSurchargeNextFrom`: jednorázový vstup (haléře), cena v kreditech, vstupů z permanentky
   *  a doplatek k permanentce (haléře; 0 = bez doplatku); null = beze změny */
  dropInPriceNext: integer("drop_in_price_next"),
  creditCostNext: integer("credit_cost_next"),
  passEntriesNext: integer("pass_entries_next"),
  passSurchargeNext: integer("pass_surcharge_next"),
  /** Místa držená pro klienty bez členství (např. 1 na Reformeru) – členové je obsadit nemůžou… */
  nonMemberSeats: integer("non_member_seats").notNull().default(0),
  /** …do tolika hodin před lekcí (168 = týden), pak je může vzít kdokoli */
  nonMemberReleaseHours: integer("non_member_release_hours").notNull().default(168),
  /** Studentský jednorázový vstup (haléře) – nabízí se u rezervace; null = bez studentské ceny */
  studentDropInPrice: integer("student_drop_in_price"),
  /** Storno zdarma do tolika hodin před lekcí (Reformer, brunch = 24); null = podle Nastavení */
  cancellationHours: integer("cancellation_hours"),
  /** Poznámka k ceně, např. „Zaváděcí cena pro rok 2026“ – ukazuje se u lekcí před `priceNoteUntil` ("YYYY-MM-DD") */
  priceNote: text("price_note").notNull().default(""),
  priceNoteUntil: text("price_note_until"),
  /** Doplatek k permanentce za místo (haléře) – strhne se vstup a doplácí se; null = bez doplatku */
  passSurcharge: integer("pass_surcharge"),
  /** Úvodní vstup zdarma na tuto lekci nejde použít */
  noFreeEntry: boolean("no_free_entry").notNull().default(false),
  /** Lekce zdarma z kartičky Pošli to dál sem platí, i když úvodní vstup zdarma ne (Reformer) */
  passCardEntry: boolean("pass_card_entry").notNull().default(false),
  /** Cena první lekce tohoto typu pro klienta, který na ní ještě nebyl (haléře) */
  firstVisitPrice: integer("first_visit_price"),
  /** Cena první lekce jen pro nováčky – kdo u nás ještě nebyl na žádné lekci */
  firstVisitNewOnly: boolean("first_visit_new_only").notNull().default(false),
  /** Kolik vstupů se strhne z permanentky (např. Reformer = 2) */
  passEntries: integer("pass_entries").notNull().default(1),
  /** Permanentka na tuto lekci neplatí (např. individuální trénink) */
  noPass: boolean("no_pass").notNull().default(false),
  /** Kredity na tuto lekci neplatí – jen členství (s doplatkem) nebo jednorázová platba (např. Reformer special) */
  noCredits: boolean("no_credits").notNull().default(false),
  /** Jednorázová cena pro dva (klient + kamarádka, haléře); null = 2× jednorázová cena */
  duoPrice: integer("duo_price"),
  /** Počítá se jako tato lekce (Reformer Duo → Reformer fusion): platí na ni lekce v ceně členství, dárkové vstupy
   *  a permanentky určené pro ni a rezervace se otevírá stejně brzy; null = samostatná lekce */
  countsAsTypeId: uuid("counts_as_type_id").references((): AnyPgColumn => classTypes.id, { onDelete: "set null" }),
  /** …a za kolik lekcí té lekce se počítá (Reformer Duo = 2 z lekcí v ceně členství i z dárkových vstupů) */
  countsAsLessons: integer("counts_as_lessons").notNull().default(1),
  /** Hledané výrazy (čárkou), např. „zumba fitness, taneční lekce“ – na stránce lekce a pro vyhledávače */
  keywords: text("keywords").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Smazaný typ, který má v historii rezervace – skrytý všude, data zůstávají. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const classSessions = pgTable(
  "class_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classTypeId: uuid("class_type_id")
      .notNull()
      .references(() => classTypes.id),
    instructorId: uuid("instructor_id").references(() => instructors.id, {
      onDelete: "set null",
    }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    durationMin: integer("duration_min").notNull(),
    capacity: integer("capacity").notNull(),
    creditCost: integer("credit_cost").notNull(),
    dropInPrice: integer("drop_in_price"),
    /** Lekce zdarma pro všechny přihlášené (open class, den otevřených dveří…) */
    isFree: boolean("is_free").notNull().default(false),
    /** Speciální termín (hosté, akce): vždy placený – neplatí vstupy zdarma (úvodní lekce, kartička, dárky) ani úvodní cena */
    noFreeEntry: boolean("no_free_entry").notNull().default(false),
    /** Jen jednorázově kartou nebo převodem (benefiční lekce): neplatí členství, permanentky, kredity, vstupy zdarma ani úvodní či studentská cena */
    dropInOnly: boolean("drop_in_only").notNull().default(false),
    /** Růžová stužka u termínu v rozvrhu (benefiční lekce) */
    ribbon: boolean("ribbon").notNull().default(false),
    room: text("room"),
    /** Vlastní název termínu (např. „Dýňový brunch“); null = název lekce */
    title: text("title"),
    /** Štítek u termínu v rozvrhu (např. „🎄 Christmas edition“); null = bez štítku */
    badge: text("badge"),
    note: text("note"),
    /** Vlastní popis termínu (akce, večírek); nahradí popis lekce na stránce termínu. null = popis lekce */
    description: text("description"),
    /** Rezervace otevřít už od (akce, brunch…); null = podle běžného rezervačního okna */
    bookingOpensAt: timestamp("booking_opens_at", { withTimezone: true }),
    /** Balíček lekcí (např. obě lekce Zumba SPECIAL jednou platbou za zvýhodněnou cenu) */
    bundleId: uuid("bundle_id").references((): AnyPgColumn => sessionBundles.id, { onDelete: "set null" }),
    status: sessionStatus("status").notNull().default("scheduled"),
    seriesId: uuid("series_id"),
    createdAt: createdAt(),
  },
  (t) => [index("class_sessions_starts_at_idx").on(t.startsAt)],
);

/**
 * Několik termínů najednou za jednu cenu (akce s víc lekcemi za sebou): jednorázově
 * jednou platbou kartou nebo převodem za všechny. Kredity, permanentky a členství
 * se strhávají za každou lekci zvlášť jako obvykle.
 */
export const sessionBundles = pgTable("session_bundles", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Název do objednávky a platby (např. „Zumba SPECIAL – obě lekce“) */
  name: text("name").notNull(),
  /** Cena za všechny lekce balíčku dohromady v haléřích */
  price: integer("price").notNull(),
  createdAt: createdAt(),
});

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: productKind("kind").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** Cena v haléřích */
  price: integer("price").notNull(),
  /** credit_pack: počet připsaných kreditů */
  credits: integer("credits"),
  /** pass/membership: počet vstupů; null u členství = neomezeně */
  entries: integer("entries"),
  validityDays: integer("validity_days"),
  /** membership: max. rezervací za týden; null = bez limitu */
  weeklyLimit: integer("weekly_limit"),
  /** membership: automatické měsíční obnovování (Stripe předplatné) */
  recurring: boolean("recurring").notNull().default(false),
  highlight: boolean("highlight").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  /** Online koupit jen klient s aktivním členstvím */
  membersOnly: boolean("members_only").notNull().default(false),
  /** Studentská cena: online koupit jen klient s ověřeným studentským statusem (users.studentUntil) */
  studentsOnly: boolean("students_only").notNull().default(false),
  /** Není v ceníku, koupit jde jen přes přímý odkaz (např. zvýhodněné členství pro vybrané) */
  linkOnly: boolean("link_only").notNull().default(false),
  /** membership: závazek v měsících; 0 = bez závazku (platí se měsíčně, zruší se ke konci měsíce) */
  commitmentMonths: integer("commitment_months").notNull().default(12),
  /** membership: lekce v ceně bez doplatku (např. Reformer) – typ lekce… */
  includedClassTypeId: uuid("included_class_type_id").references((): AnyPgColumn => classTypes.id, { onDelete: "set null" }),
  /** …a kolik jich je v ceně za kalendářní měsíc; 0 = žádné */
  includedPerMonth: integer("included_per_month").notNull().default(0),
  /** Prodává se od / do (ceník na další rok); null = bez omezení */
  saleFrom: timestamp("sale_from", { withTimezone: true }),
  saleUntil: timestamp("sale_until", { withTimezone: true }),
  /** Předprodej: koupit jde už od tohoto dne, platit začne až od „Prodává se od“; null = bez předprodeje */
  presaleFrom: timestamp("presale_from", { withTimezone: true }),
  /** membership: nejvýš tolik platných členství najednou (omezený počet členství); null = bez limitu */
  maxActive: integer("max_active"),
  /** pass: platí jen na tento typ lekce (Permanentka Reformer) – 1 vstup = 1 lekce a rezervace se otevírá
   *  stejně brzy jako u členství s touto lekcí v ceně; null = na kteroukoli */
  classTypeId: uuid("class_type_id").references((): AnyPgColumn => classTypes.id, { onDelete: "set null" }),
  /** Bere místo z omezeného počtu jiného produktu (Permanentka Reformer z Členství Reformer): platná a nevyčerpaná
   *  se počítá do jeho limitu; null = vlastní limit (maxActive) */
  sharesPlacesWith: uuid("shares_places_with").references((): AnyPgColumn => products.id, { onDelete: "set null" }),
  /** massage_pass: na kterou masáž; null = na kteroukoli */
  massageServiceId: uuid("massage_service_id").references((): AnyPgColumn => massageServices.id),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Smazaný produkt, který už někdo koupil – skrytý, historie zůstává. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").generatedAlwaysAsIdentity({ startWith: 1001 }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    kind: orderKind("kind").notNull(),
    productId: uuid("product_id").references(() => products.id),
    sessionId: uuid("session_id").references(() => classSessions.id),
    /** kind = surcharge: rezervace, za kterou se doplácí */
    bookingId: uuid("booking_id").references((): AnyPgColumn => bookings.id, { onDelete: "set null" }),
    /** kind = massage: placená masáž */
    massageBookingId: uuid("massage_booking_id").references((): AnyPgColumn => massageBookings.id, { onDelete: "set null" }),
    /** kind = membership_fee: měsíc "YYYY-MM" */
    period: text("period"),
    description: text("description").notNull(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("CZK"),
    status: orderStatus("status").notNull().default("pending"),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref"),
    subscriptionId: text("subscription_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** an unpaid drop-in by transfer let go of its place – the client has been told */
    expiryNotifiedAt: timestamp("expiry_notified_at", { withTimezone: true }),
    /** the studio heard a drop-in waits for a transfer to check… */
    studioNotifiedAt: timestamp("studio_notified_at", { withTimezone: true }),
    /** …and was reminded shortly before its deadline */
    studioRemindedAt: timestamp("studio_reminded_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("orders_provider_ref_idx").on(t.provider, t.providerRef),
    index("orders_user_idx").on(t.userId),
    index("orders_period_idx").on(t.kind, t.period),
  ],
);

/** Zmražení členství: a week a member freezes (holiday, illness…) – no classes then, that month's fee is lower. */
export const vacations = pgTable(
  "vacations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** first and last day, Prague ("YYYY-MM-DD") */
    startsOn: text("starts_on").notNull(),
    endsOn: text("ends_on").notNull(),
    /** planned by the studio (no notice or yearly limit) */
    byStudio: boolean("by_studio").notNull().default(false),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("vacations_user_idx").on(t.userId)],
);

/**
 * A vacation's discount for the days in one month. It lowers that month's fee, or the next
 * one when that was paid already; without an order yet, the monthly run takes it off.
 */
export const vacationDiscounts = pgTable(
  "vacation_discounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vacationId: uuid("vacation_id")
      .notNull()
      .references(() => vacations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** the month the days are in */
    period: text("period").notNull(),
    days: integer("days").notNull(),
    /** the month whose fee it lowers */
    feePeriod: text("fee_period").notNull(),
    amount: integer("amount").notNull(),
    /** the fee order it lowered (null = not issued yet) */
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("vacation_discounts_fee_idx").on(t.feePeriod, t.userId)],
);

/**
 * Dárek za včasnou rezervaci 2027: who signed up for a new membership in time, and when –
 * by 30. 11. Fitness Ježíšek brings a gift in December (the studio ticks it off here).
 */
export const earlyBookings = pgTable("early_bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  /** the membership they signed up with */
  membershipId: uuid("membership_id").references((): AnyPgColumn => entitlements.id, { onDelete: "set null" }),
  /** when they signed up: ordered, or the studio set the membership up */
  signedUpAt: timestamp("signed_up_at", { withTimezone: true }).notNull(),
  /** the 4 Reformer lessons without the surcharge */
  giftId: uuid("gift_id").references((): AnyPgColumn => entitlements.id, { onDelete: "set null" }),
  /** Fitness Ježíšek's gift handed over */
  santaGivenAt: timestamp("santa_given_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export type EarlyBooking = typeof earlyBookings.$inferSelect;

export type Vacation = typeof vacations.$inferSelect;
export type VacationDiscount = typeof vacationDiscounts.$inferSelect;

/**
 * Vydaná potvrzení pro zdravotní pojišťovnu. Kód z dokladu ověří kdokoli na
 * /overeni – doklad tak platí i bez razítka a podpisu.
 */
export const insuranceConfirmations = pgTable(
  "insurance_confirmations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "7KQ4M2PX" – na dokladu jako 7KQ4-M2PX */
    code: text("code").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    name: text("name").notNull(),
    birthDate: text("birth_date"),
    /** Celkem uhrazeno v haléřích */
    total: integer("total").notNull(),
    payments: integer("payments").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("insurance_confirmations_user_idx").on(t.userId, t.year)],
);

export const entitlements = pgTable(
  "entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: entitlementKind("kind").notNull(),
    productId: uuid("product_id").references(() => products.id),
    orderId: uuid("order_id").references(() => orders.id),
    name: text("name").notNull(),
    /** null = neomezený počet vstupů */
    entriesTotal: integer("entries_total"),
    entriesUsed: integer("entries_used").notNull().default(0),
    weeklyLimit: integer("weekly_limit"),
    /** massage_pass: na kterou masáž; null = na kteroukoli */
    massageServiceId: uuid("massage_service_id").references((): AnyPgColumn => massageServices.id),
    /** Platí jen na tento typ lekce (např. vstup zdarma na Reformer); null = na kteroukoli */
    classTypeId: uuid("class_type_id").references((): AnyPgColumn => classTypes.id, { onDelete: "set null" }),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
    status: entitlementStatus("status").notNull().default("active"),
    subscriptionId: text("subscription_id"),
    /** předplatné zrušeno ke konci období */
    renewalCancelled: boolean("renewal_cancelled").notNull().default(false),
    /** membership: vlastní měsíční příspěvek v haléřích; null = výchozí z Nastavení */
    monthlyFee: integer("monthly_fee"),
    /** …do kterého měsíce ("YYYY-MM") vlastní příspěvek platí, pak monthlyFeeAfter (speciální cena na pár měsíců); null = bez konce */
    monthlyFeeUntil: text("monthly_fee_until"),
    /** …příspěvek po monthlyFeeUntil v haléřích (např. 2 000 Kč do prosince, pak 1 000 Kč); null = výchozí z Nastavení */
    monthlyFeeAfter: integer("monthly_fee_after"),
    /** membership přepnutá na vyšší od pozdějšího měsíce (includedFrom): příspěvek za měsíce před přechodem; null = výchozí z Nastavení */
    monthlyFeeBefore: integer("monthly_fee_before"),
    /** membership: lekce v ceně bez doplatku (např. 4× Reformer měsíčně) – typ lekce a počet za kalendářní měsíc */
    includedClassTypeId: uuid("included_class_type_id").references((): AnyPgColumn => classTypes.id, { onDelete: "set null" }),
    includedPerMonth: integer("included_per_month").notNull().default(0),
    /** Od kterého měsíce ("YYYY-MM") lekce v ceně platí – přechod na vyšší členství platí od dalšího měsíce; null = hned */
    includedFrom: text("included_from"),
    /** Přihlásit se jde jen v den lekce – zbylé volné místo (např. Reformer zdarma pro rodinu) */
    sameDayOnly: boolean("same_day_only").notNull().default(false),
    /** Jen na lekce začínající před touto hodinou (12 = ranní); null = kdykoli */
    beforeHour: integer("before_hour"),
    note: text("note"),
    /** Vstup zdarma s nevyužitými vstupy: klientovi přišla připomínka týden předem… */
    expiryWarnedAt: timestamp("expiry_warned_at", { withTimezone: true }),
    /** …a poslední den před vypršením */
    lastCallAt: timestamp("last_call_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("entitlements_user_idx").on(t.userId)],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "cascade" }),
    status: bookingStatus("status").notNull(),
    method: bookingMethod("method"),
    creditsCharged: integer("credits_charged").notNull().default(0),
    /** Kolik vstupů se strhlo z permanentky (při zrušení se vrací totéž) */
    entriesCharged: integer("entries_charged").notNull().default(0),
    entitlementId: uuid("entitlement_id").references(() => entitlements.id, { onDelete: "set null" }),
    /** Kamarádka bez účtu, kterou klient přivede (+1); null = jen klient */
    guestName: text("guest_name"),
    /** Kolik míst rezervace zabírá (1, s kamarádkou 2) */
    seats: integer("seats").notNull().default(1),
    /** Místa, která si studio (admin) drží pro sebe – nejde o klienta, nechodí připomínky */
    isHold: boolean("is_hold").notNull().default(false),
    orderId: uuid("order_id").references(() => orders.id),
    lateCancel: boolean("late_cancel").notNull().default(false),
    /** Doplatek člena placený na místě (haléře) */
    surcharge: integer("surcharge").notNull().default(0),
    surchargePaidAt: timestamp("surcharge_paid_at", { withTimezone: true }),
    /** Kdy recepce naposledy připomněla nezaplacený vstup / doplatek */
    paymentRemindedAt: timestamp("payment_reminded_at", { withTimezone: true }),
    /** Kdy odešla připomínka den předem */
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    // jeden klient = max. jedna aktivní rezervace na lekci
    uniqueIndex("bookings_active_unique")
      .on(t.userId, t.sessionId)
      .where(sql`${t.status} <> 'cancelled'`),
    index("bookings_session_idx").on(t.sessionId),
  ],
);

export const creditTransactions = pgTable(
  "credit_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    reason: creditReason("reason").notNull(),
    bookingId: uuid("booking_id").references(() => bookings.id),
    orderId: uuid("order_id").references(() => orders.id),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("credit_tx_user_idx").on(t.userId)],
);

/** Dárkové poukazy – koupené na webu nebo vydané na recepci, uplatní se kódem. */
export const vouchers = pgTable(
  "vouchers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "7KQ4M2PX" – na poukazu jako 7KQ4-M2PX */
    code: text("code").notNull().unique(),
    kind: voucherKind("kind").notNull(),
    /** kind = product: co obdarovaný dostane */
    productId: uuid("product_id").references(() => products.id),
    /** Snapshot názvu („Permanentka 10 vstupů“, „Poukaz na 1 000 Kč“) */
    title: text("title").notNull(),
    /** Zaplacená cena / hodnota poukazu v haléřích */
    amount: integer("amount").notNull(),
    /** kind = amount: kolik kreditů se připíše */
    credits: integer("credits"),
    /** „Pro koho“ a věnování – vytiskne se na poukaz */
    recipientName: text("recipient_name"),
    message: text("message"),
    buyerId: uuid("buyer_id").references(() => users.id, { onDelete: "set null" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    /** Zaplaceno → poukaz platí */
    paidAt: timestamp("paid_at", { withTimezone: true }),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    redeemedBy: uuid("redeemed_by").references(() => users.id, { onDelete: "set null" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** Kupující dostal e-mail, že je poukaz připravený */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("vouchers_buyer_idx").on(t.buyerId), index("vouchers_order_idx").on(t.orderId)],
);

/** Pozvi kamarádku: kdo koho pozval a kdy za to dostal odměnu. */
export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referrerId: uuid("referrer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** pozvaná kamarádka – každá jen jednou */
    friendId: uuid("friend_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** kamarádka poprvé zaplatila → odměna připsána */
    rewardedAt: timestamp("rewarded_at", { withTimezone: true }),
    rewardEntitlementId: uuid("reward_entitlement_id").references(() => entitlements.id, { onDelete: "set null" }),
    /** pozvávající dostala poděkování */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("referrals_referrer_idx").on(t.referrerId)],
);

/** Pošli to dál: vytištěné kartičky s QR, které putují od člověka k člověku. */
export const passCards = pgTable("pass_cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** v QR kódu: octopush.fit/karta/7F3A9C */
  code: text("code").notNull().unique(),
  /** „Kartička 1“ */
  label: text("label").notNull(),
  /** u koho kartička teď je – kdo ji má poslat dál */
  holderId: uuid("holder_id").references(() => users.id, { onDelete: "set null" }),
  /** ztracená nebo stažená kartička – registrace přes ni už nic nedá */
  isActive: boolean("is_active").notNull().default(true),
  /** volná místa: nabitá kartička má 2 (pro dva nové lidi), každá registrace jedno zabere;
   *  po druhé registraci (nebo „Přijdu sama“) se hned znovu nabije */
  placesLeft: integer("places_left").notNull().default(2),
  /** do kdy ji musí někdo využít, jinak propadne – měsíc od posledního použití
   *  (u nové kartičky od prvního naskenování); null = ještě se nepočítá */
  validUntil: timestamp("valid_until", { withTimezone: true }),
  /** studio dostalo upozornění, že kartička propadla */
  expiredNotifiedAt: timestamp("expired_notified_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Kdo přišel na kterou kartičku a od koho ji dostal. */
export const passCardUses = pgTable(
  "pass_card_uses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => passCards.id, { onDelete: "cascade" }),
    /** nová klientka – na kartičku jen jednou */
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** kdo jí kartičku předal (držitel v tu chvíli) */
    fromUserId: uuid("from_user_id").references(() => users.id, { onDelete: "set null" }),
    /** lekce zdarma, kterou s kartičkou dostala (platí „Kartičkou Pošli to dál“) */
    entitlementId: uuid("entitlement_id").references(() => entitlements.id, { onDelete: "set null" }),
    /** studio dostalo upozornění na registraci / na rezervaci lekce */
    registeredNotifiedAt: timestamp("registered_notified_at", { withTimezone: true }),
    bookedNotifiedAt: timestamp("booked_notified_at", { withTimezone: true }),
    /** kolo skončilo (obsazená obě místa nebo „Přijdu sama“) – kartička je zase nabitá */
    rechargedAt: timestamp("recharged_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("pass_card_uses_card_idx").on(t.cardId)],
);

/** Kdy někdo otevřel stránku kartičky – naskenoval QR kód, nebo přišel přes odkaz z ní (přehled v adminu). */
export const passCardScans = pgTable(
  "pass_card_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => passCards.id, { onDelete: "cascade" }),
    /** přihlášený klient, který ji otevřel; jinak null */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("pass_card_scans_card_idx").on(t.cardId), index("pass_card_scans_created_idx").on(t.createdAt)],
);

export const announcements = pgTable("announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  isPinned: boolean("is_pinned").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(true),
  createdAt: createdAt(),
});

/** Hromadná zpráva – newsletter, SMS nebo WhatsApp. */
/** Reakce klientů na aktuality (nástěnka). */
export const announcementComments = pgTable(
  "announcement_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (t) => [index("announcement_comments_ann_idx").on(t.announcementId)],
);

/** Emoji reakce na příspěvek nástěnky – každý uživatel jednou od každého emoji. */
export const announcementReactions = pgTable(
  "announcement_reactions",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.userId, t.emoji] })],
);

export const campaigns = pgTable("campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  channel: channel("channel").notNull(),
  /** marketing = jen se souhlasem; service = provozní info klientům (zrušená lekce, zavřeno…) */
  purpose: text("purpose").notNull().default("marketing"),
  name: text("name").notNull(),
  subject: text("subject"),
  body: text("body").notNull().default(""),
  /** WhatsApp: schválená šablona Meta + parametry (mohou obsahovat {{jmeno}}) */
  waTemplate: text("wa_template"),
  waLanguage: text("wa_language"),
  waParams: jsonb("wa_params").$type<string[]>(),
  audience: jsonb("audience").$type<Audience>().notNull(),
  status: campaignStatus("status").notNull().default("draft"),
  recipientCount: integer("recipient_count").notNull().default(0),
  sentCount: integer("sent_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
});

export type Audience = {
  segment:
    | "all"
    | "members"
    | "passes"
    | "inactive"
    | "new"
    | "class_type"
    | "session"
    | "people";
  days?: number;
  /** Hand-picked clients (segment "people"). */
  userIds?: string[];
  classTypeId?: string;
  sessionId?: string;
};

export const campaignMessages = pgTable(
  "campaign_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    to: text("to").notNull(),
    status: messageStatus("status").notNull().default("queued"),
    providerRef: text("provider_ref"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("campaign_messages_unique").on(t.campaignId, t.userId),
    index("campaign_messages_status_idx").on(t.campaignId, t.status),
  ],
);

/** Editovatelné texty a obrázky webu (klíč → hodnota); chybějící klíč = výchozí text z kódu. */
export const content = pgTable("content", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/** Nahrané obrázky (zmenšené, WebP) – servírované z /media/<id>.webp */
export const media = pgTable("media", {
  id: uuid("id").primaryKey().defaultRandom(),
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  width: integer("width"),
  height: integer("height"),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

/**
 * Fotka ISIC / potvrzení o studiu, kterou klient nahrál k ověření studentské ceny.
 * Soukromá – vidí ji jen recepce, nejde do záloh a po ověření se smaže.
 */
export const studentProofs = pgTable("student_proofs", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
  size: integer("size").notNull(),
  createdAt: createdAt(),
});

/** Záznam o opalování – kolik minut se odečetlo z které permanentky. */
export const solariumUses = pgTable(
  "solarium_uses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entitlementId: uuid("entitlement_id").references(() => entitlements.id, { onDelete: "set null" }),
    minutes: integer("minutes").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("solarium_uses_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------ masáže */

export const massagePayment = pgEnum("massage_payment", ["on_site", "transfer", "pass"]);
export const massageBookingStatus = pgEnum("massage_booking_status", ["confirmed", "cancelled"]);

/** Nabídka masáží (druh + délka + cena). */
export const massageServices = pgTable("massage_services", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull().default(""),
  durationMin: integer("duration_min").notNull().default(60),
  /** Jednorázová cena v haléřích */
  price: integer("price").notNull(),
  /** Cena pro členy (aktivní členství) v haléřích; null = stejná jako jednorázová */
  memberPrice: integer("member_price"),
  imageUrl: text("image_url"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Smazaná masáž s historií rezervací – skrytá, data zůstávají. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Časová okna, kdy se masíruje – z nich se počítají volné termíny. */
export const massageAvailability = pgTable(
  "massage_availability",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("massage_availability_starts_idx").on(t.startsAt)],
);

export const massageBookings = pgTable(
  "massage_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = zapsáno ručně na recepci (host bez účtu) */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => massageServices.id),
    /** Snapshot v době rezervace */
    serviceName: text("service_name").notNull(),
    price: integer("price").notNull(),
    /** Účtována cena pro členy */
    memberRate: boolean("member_rate").notNull().default(false),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    payment: massagePayment("payment").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** payment = pass: ze které permanentky se strhl vstup */
    entitlementId: uuid("entitlement_id").references(() => entitlements.id, { onDelete: "set null" }),
    status: massageBookingStatus("status").notNull().default("confirmed"),
    variableSymbol: integer("variable_symbol").generatedAlwaysAsIdentity({ startWith: 10001 }),
    guestName: text("guest_name"),
    guestPhone: text("guest_phone"),
    guestEmail: text("guest_email"),
    /** Kdy odešla připomínka den předem */
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    note: text("note"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("massage_bookings_starts_idx").on(t.startsAt)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const wishKind = pgEnum("wish_kind", ["idea", "wish", "praise", "concern"]);
export const wishStatus = pgEnum("wish_status", ["new", "read", "resolved"]);

/**
 * Schránka přání a nápadů – vzkazy klientů studiu. Klient sám rozhodne, jestli
 * smí být vzkaz (po schválení studiem) i veřejně na webu a jestli ho podepíše.
 */
export const wishes = pgTable(
  "wishes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: wishKind("kind").notNull(),
    body: text("body").notNull(),
    /** Klient svolil, že vzkaz může být na webu (zveřejní ho až studio). */
    allowPublic: boolean("allow_public").notNull().default(false),
    /** Studio neuvidí, kdo vzkaz napsal. */
    anonymous: boolean("anonymous").notNull().default(false),
    /** Podpis na webu – přezdívka nebo křestní jméno v době odeslání; null = anonymně. */
    signature: text("signature"),
    status: wishStatus("status").notNull().default("new"),
    published: boolean("published").notNull().default(false),
    reply: text("reply"),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("wishes_user_idx").on(t.userId), index("wishes_status_idx").on(t.status)],
);

/** Recenze – od klientů z webu (čekají na schválení) nebo vložené adminem (Google, starý web). */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: ["pending", "approved", "hidden"] }).notNull().default("pending"),
    source: text("source", { enum: ["web", "google", "facebook", "manual"] }).notNull().default("web"),
    isFeatured: boolean("is_featured").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reviews_user_idx").on(t.userId)],
);

/** Pokusy o přihlášení / obnovu hesla – ochrana proti hádání hesel a spamování e-mailů. */
export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: ["login", "reset", "register", "voucher"] }).notNull(),
    key: text("key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("auth_attempts_key_idx").on(t.kind, t.key, t.createdAt)],
);

/** Push notifikace: zařízení (prohlížeč / aplikace na ploše), která si je zapnula. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/** Týdenní (a ruční) zálohy dat – gzip JSON všech tabulek kromě obsahu obrázků. */
export const backups = pgTable("backups", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind", { enum: ["auto", "manual"] }).notNull(),
  size: integer("size").notNull(),
  counts: jsonb("counts").$type<Record<string, number>>().notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type Wish = typeof wishes.$inferSelect;
export type ClassType = typeof classTypes.$inferSelect;
export type ClassSession = typeof classSessions.$inferSelect;
export type Instructor = typeof instructors.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type InsuranceConfirmation = typeof insuranceConfirmations.$inferSelect;
export type Entitlement = typeof entitlements.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
export type Voucher = typeof vouchers.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type MassageService = typeof massageServices.$inferSelect;
export type MassageBooking = typeof massageBookings.$inferSelect;
export type MassageWindow = typeof massageAvailability.$inferSelect;
