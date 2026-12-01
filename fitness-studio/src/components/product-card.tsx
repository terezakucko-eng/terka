import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { buyProductAction } from "@/app/actions/booking";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, cx } from "@/components/ui";
import type { Product } from "@/db/schema";
import { credits, entries, formatPrice } from "@/lib/money";
import { cardPayments } from "@/lib/payments";
import { STUDENT_CONFIRM } from "@/lib/student";
import { placesLeftLabel } from "@/lib/price-list";
import { Em } from "@/components/em";

const weeks = (n: number) => (n === 1 ? "týden" : n < 5 ? `${n} týdny` : `${n} týdnů`);

function perks(p: Product, includedClass?: string, priorityWeeks = 0): string[] {
  switch (p.kind) {
    case "membership":
      return [
        ...(p.includedPerMonth > 0 ? [`${p.includedPerMonth}× ${includedClass ?? "lekce"} měsíčně v ceně – bez doplatku`] : []),
        ...(p.includedPerMonth > 0 && priorityWeeks > 0
          ? [`Přednostní rezervace na ${includedClass ?? "tyto lekce"} – o ${weeks(priorityWeeks)} dřív než ostatní členové`]
          : []),
        p.weeklyLimit ? `Až ${p.weeklyLimit} standardní skupinové lekce týdně` : "Neomezený vstup na standardní skupinové lekce",
        "Zvýhodněný vstup na lekce Reformer a individuální tréninky",
        "Přednostní rezervace – termíny si zamluvíš dřív než ostatní",
        "Přednost v pořadníku, když je lekce plná",
        "Slevy na služby studia",
        "Vstup zdarma do posilovací a cardio zóny",
        "Vstup do infrasauny zdarma",
        "…a další výhody",
      ];
    case "pass":
      return [
        entries(p.entries ?? 0),
        // a pass just for one class (Permanentka Reformer)
        ...(p.classTypeId ? [`Platí jen na ${includedClass ?? "jednu lekci"} – 1 vstup = 1 lekce`] : []),
        ...(p.classTypeId && priorityWeeks > 0
          ? [`Přednostní rezervace na ${includedClass ?? "tyto lekce"} – o ${weeks(priorityWeeks)} dřív i než členové`]
          : []),
        `Platnost ${p.validityDays} dní`,
        ...((p.entries ?? 0) > 1 ? [`Cena za vstup ${formatPrice(Math.round(p.price / (p.entries ?? 1)))}`] : []),
      ];
    case "solarium":
      return [
        `${p.entries ?? 0} minut solária`,
        `Platnost ${p.validityDays} dní`,
        `Cena za minutu ${formatPrice(Math.round(p.price / (p.entries || 1)))}`,
        ...(p.membersOnly ? ["Jen pro členy"] : []),
      ];
    case "massage_pass":
      return [
        `${p.entries ?? 0}× masáž`,
        `Platnost ${p.validityDays} dní`,
        `Cena za masáž ${formatPrice(Math.round(p.price / (p.entries || 1)))}`,
        "Termín si rezervuješ online, vstup se strhne sám",
      ];
    case "credit_pack":
      return [
        credits(p.credits ?? 0),
        p.validityDays ? `Platí ${p.validityDays} dní od posledního dobití` : "Kredit nepropadá",
        `1 kredit = ${formatPrice(Math.round(p.price / (p.credits || 1)))}`,
      ];
  }
}

/** Price list card with the buy button (shared by /cenik and link-only /cenik/[id]). */
export function ProductCard({
  p,
  loggedIn,
  next,
  passNotes = [],
  passExclusions = [],
  creditNotes = [],
  includedClass,
  priorityWeeks = 0,
  memberNotes = [],
  saleNote,
  startsOn,
  placesLeft = null,
  studentUnverified = false,
  switchInAccount = false,
}: {
  p: Product;
  loggedIn: boolean;
  next: string;
  /** e.g. "Reformer fusion = 2 vstupy" – shown on pass cards */
  passNotes?: string[];
  /** e.g. "Neplatí na: Individuální trénink" – shown on pass cards with a red minus */
  passExclusions?: string[];
  /** e.g. "Většina lekcí: 220 kreditů" – shown on credit pack cards */
  creditNotes?: string[];
  /** membership with lessons included / pass just for one class: the class name (e.g. "Reformer fusion") */
  includedClass?: string;
  /** Settings → priority booking of the included class (weeks before other members) */
  priorityWeeks?: number;
  /** What a membership with commitment brings on top (Zmražení členství, the early-booking gift) */
  memberNotes?: string[];
  /** Not sold yet (next year's price list): "V prodeji od 1. 1. 2027" instead of the buy buttons */
  saleNote?: string;
  /** In presale: bought now, it starts on this day ("1. 1. 2027") */
  startsOn?: string;
  /** Limited membership, or a pass taking places from one: places left (null = no limit) */
  placesLeft?: number | null;
  /** Student price and the client isn't verified yet – she confirms she studies when buying */
  studentUnverified?: boolean;
  /** A member moves up to this membership in Můj účet – no buy buttons */
  switchInAccount?: boolean;
}) {
  const card = cardPayments();
  return (
    <article
                    className={cx(
                      "flex flex-col rounded-2xl border p-6",
                      p.highlight ? "border-zlato bg-les text-papir" : "border-linka/60 bg-white/50",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-xl font-semibold">{p.name}</h3>
                      {p.highlight && <Badge tone="solid">Oblíbené</Badge>}
                    </div>
                    <p className={cx("mt-2 text-sm", p.highlight ? "text-papir/70" : "text-les/60")}><Em text={p.description} strongClassName="font-semibold" /></p>
                    <p className={cx("mt-6 text-4xl font-light", p.highlight && "text-gold")}>
                      {formatPrice(p.price)}
                      {p.kind === "membership" && p.recurring && <span className="text-base"> / měsíc</span>}
                    </p>
                    {placesLeft !== null && (
                      <p className={cx("mt-3 text-sm font-semibold", p.highlight ? "text-zlato-light" : "text-zeme")}>
                        {placesLeft > 0
                          ? placesLeftLabel(placesLeft, p.kind !== "membership")
                          : "Teď obsazeno"}
                      </p>
                    )}
                    <ul className="mt-5 flex-1 space-y-2 text-sm">
                      {[...(p.studentsOnly ? ["Studentská cena – s ISIC nebo potvrzením o studiu"] : []), ...perks(p, includedClass, priorityWeeks), ...memberNotes, ...(p.kind === "pass" && !p.classTypeId ? passNotes : p.kind === "credit_pack" ? creditNotes : [])].map((x) => (
                        <li key={x} className="flex gap-2">
                          <Check className={cx("mt-0.5 size-4 shrink-0", p.highlight ? "text-zlato" : "text-salvej")} /> {x}
                        </li>
                      ))}
                      {p.kind === "pass" &&
                        !p.classTypeId &&
                        passExclusions.map((x) => (
                          <li key={x} className="flex gap-2">
                            <Minus className={cx("mt-0.5 size-4 shrink-0", p.highlight ? "text-[#e8836b]" : "text-chyba")} /> {x}
                          </li>
                        ))}
                    </ul>
                    {p.kind === "membership" && (
                      // a condition, not a perk – no check mark
                      <p className={cx("mt-5 border-t pt-4 text-xs", p.highlight ? "border-papir/15 text-papir/60" : "border-linka/60 text-les/60")}>
                        {p.commitmentMonths > 0
                          ? `Členství je závazné na ${p.commitmentMonths} měsíců – ${p.commitmentMonths} měsíčních plateb po ${formatPrice(p.price)}.`
                          : `Bez závazku – platíš ${formatPrice(p.price)} měsíčně a zrušit můžeš kdykoli ke konci zaplaceného měsíce v Můj účet.`}
                      </p>
                    )}
                    {saleNote ? (
                      <p className={cx("mt-6 rounded-xl px-4 py-3 text-center text-sm font-semibold", p.highlight ? "bg-papir/10" : "bg-krem/60")}>
                        {saleNote}
                        {p.kind === "membership" && p.includedPerMonth > 0 && (
                          <span className="mt-1 block text-xs font-normal">Máš členství se závazkem? Přechod si můžeš zamluvit už teď v Můj účet.</span>
                        )}
                      </p>
                    ) : switchInAccount ? (
                      <div className={cx("mt-6 rounded-xl px-4 py-3 text-center text-sm", p.highlight ? "bg-papir/10" : "bg-krem/60")}>
                        Členství už máš – na {p.name} přejdeš v Můj účet, bez nového závazku.
                        <ButtonLink href="/ucet" variant={p.highlight ? "gold" : "dark"} className="mt-3 w-full">
                          Přejít v Můj účet
                        </ButtonLink>
                      </div>
                    ) : placesLeft === 0 ? (
                      <p className={cx("mt-6 rounded-xl px-4 py-3 text-center text-sm", p.highlight ? "bg-papir/10" : "bg-krem/60")}>
                        {p.kind === "membership" ? "Všechna členství jsou obsazená" : "Všechna místa jsou obsazená"} – napiš nám a dáme ti vědět, až se nějaké uvolní.
                      </p>
                    ) : loggedIn ? (
                      <ActionForm action={buyProductAction} className="mt-6 space-y-2">
                        {startsOn && <PresaleNote p={p} startsOn={startsOn} />}
                        <input type="hidden" name="productId" value={p.id} />
                        {p.studentsOnly && studentUnverified && (
                          <label className={cx("mb-3 flex gap-3 text-xs", p.highlight ? "text-papir/80" : "text-les/70")}>
                            <input type="checkbox" name="student" required className="mt-0.5 size-4 shrink-0 accent-[#c9a26b]" />
                            <span>{STUDENT_CONFIRM}</span>
                          </label>
                        )}
                        {p.kind === "membership" && (
                          <label className={cx("mb-3 flex gap-3 text-xs", p.highlight ? "text-papir/80" : "text-les/70")}>
                            <input type="checkbox" name="commitment" required className="mt-0.5 size-4 shrink-0 accent-[#c9a26b]" />
                            <span>
                              {p.commitmentMonths > 0 ? `Beru na vědomí, že členství je závazné na ${p.commitmentMonths} měsíců, a souhlasím s` : "Souhlasím s"}{"\u00a0"}
                              <Link href="/obchodni-podminky" target="_blank" className="underline">obchodními podmínkami</Link>.
                            </span>
                          </label>
                        )}
                        {/* next year's membership in presale: ordered now, paid with the first monthly fee request in December */}
                        {startsOn && p.kind === "membership" ? (
                          <SubmitButton name="pay" value="reserve" variant={p.highlight ? "gold" : "dark"} className="w-full" pendingText="Moment…">
                            Objednat – platíš až v prosinci
                          </SubmitButton>
                        ) : (
                          <>
                        {card && (
                          <SubmitButton name="pay" value="card" variant={p.highlight ? "gold" : "dark"} className="w-full" pendingText="Moment…">
                            {p.kind === "membership" && p.recurring && !startsOn ? "Platit kartou měsíčně" : "Koupit – kartou"}
                          </SubmitButton>
                        )}
                        {/* on the dark (highlighted) card the plain outline would vanish – the light one stays visible */}
                        <SubmitButton name="pay" value="transfer" variant={card ? (p.highlight ? "outline-light" : "outline") : p.highlight ? "gold" : "dark"} className="w-full" pendingText="Moment…">
                          {card ? "Převodem (QR)" : "Koupit – platba převodem"}
                        </SubmitButton>
                          </>
                        )}
                      </ActionForm>
                    ) : (
                      <div className="mt-6 space-y-2">
                        {startsOn && <PresaleNote p={p} startsOn={startsOn} />}
                        <ButtonLink href={`/prihlaseni?next=${encodeURIComponent(next)}`} variant={p.highlight ? "gold" : "outline"} className="w-full">
                          Přihlásit a koupit
                        </ButtonLink>
                      </div>
                    )}
                  </article>
  );
}

/** "Platí od 1. 1. 2027" above the buy buttons of a product in presale. */
function PresaleNote({ p, startsOn }: { p: Product; startsOn: string }) {
  return (
    <p className={cx("mb-3 rounded-xl px-4 py-3 text-center text-sm", p.highlight ? "bg-papir/10" : "bg-krem/60")}>
      <span className="font-semibold">Platí od {startsOn}</span> – {p.kind === "membership" ? "objednej si ho už teď" : "koupit můžeš už teď"}.
      {p.kind === "membership" && (
        <span className="mt-1 block text-xs">Teď nic neplatíš – výzvu k platbě za první měsíc ti pošleme v prosinci, zaplatíš kartou nebo převodem.</span>
      )}
      {p.kind === "membership" && p.includedPerMonth > 0 && (
        <span className="mt-1 block text-xs">Máš už členství se závazkem? Přechod si zamluvíš v Můj účet.</span>
      )}
    </p>
  );
}
