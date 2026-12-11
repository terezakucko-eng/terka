import type { Metadata } from "next";
import { availabilityText } from "@/components/session-card";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarPlus, Clock, MapPin } from "lucide-react";
import { getDb } from "@/db";
import { bookAction, cancelBookingAction, waitlistAction } from "@/app/actions/booking";
import { ActionForm, SubmitButton } from "@/components/forms";
import { HealthCheckbox } from "@/components/health-checkbox";
import { cardPayments } from "@/lib/payments";
import { VideoEmbed } from "@/components/video-embed";
import { Badge, ButtonLink, Card, Container, Eyebrow, cx } from "@/components/ui";
import { Ribbon } from "@/components/ribbon";
import { DROP_IN_ONLY, WAITLIST_DROP_IN_ONLY, memberSurchargeFor, membershipIncluding, passSurchargeFor, sessionForUser, stateMessage, usableCredit } from "@/domain/booking";
import { getCurrentUser } from "@/lib/auth";
import { dateKey, formatDateTime, formatDay, formatOpens, formatRange, formatTime } from "@/lib/dates";
import { priceNoteOn, typeOn } from "@/lib/price-list";

/** "5. 10." already ends the sentence, "5. 10. v 18:00" needs its full stop */
const endSentence = (s: string) => (s.endsWith(".") ? s : `${s}.`);
import { credits, entriesLabel, formatPrice } from "@/lib/money";
import { sessionDetail } from "@/lib/queries";
import { getContent } from "@/content";
import { STUDENT_CONFIRM, isStudent } from "@/lib/student";
import { StudentConfirm } from "@/components/student-confirm";
import { SurchargePay } from "@/components/surcharge-pay";
import { googleCalendarLink } from "@/lib/ics";
import { lessonEvent } from "@/domain/calendar";
import { Em } from "@/components/em";

const UUID = /^[0-9a-f-]{36}$/i;

export async function generateMetadata({ params }: PageProps<"/rozvrh/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return {};
  const r = await sessionDetail(await getDb(), id);
  return r ? { title: `${r.ct.name} – ${formatDay(r.s.startsAt)}`, robots: { index: false } } : {};
}

export default async function SessionPage({ params, searchParams }: PageProps<"/rozvrh/[id]">) {
  const { id } = await params;
  const { plus1, balicek } = await searchParams;
  if (!UUID.test(id)) notFound();
  const db = await getDb();
  const detail = await sessionDetail(db, id);
  if (!detail) notFound();
  const [user, c] = await Promise.all([getCurrentUser(), getContent()]);
  const address = `${c("site.street")}, ${c("site.city")}`;
  const view = (await sessionForUser(db, id, user?.id ?? null, undefined, plus1 === "1" ? 2 : 1))!;
  const { s } = detail;
  // the pass terms of the session's price list (from 1. 1. 2027 one entry and a surcharge on Reformer)
  const ct = typeOn(detail.ct, dateKey(s.startsAt));
  const left = Math.max(0, s.capacity - view.occupied);
  // a charity class has only its entry fee – nothing about memberships, passes or credits
  const entitled = !s.isFree && !s.dropInOnly;
  const surcharge = entitled ? memberSurchargeFor(ct, s) : 0;
  const passSurcharge = !entitled || ct.noPass ? 0 : passSurchargeFor(ct);
  const tier = surcharge > 0 ? await membershipIncluding(db, ct.id, s.startsAt) : null;
  // "S Členstvím Reformer máš 4 měsíčně bez doplatku."
  const tierNote = tier && (
    <>
      {" "}
      {tier.name} má {tier.perMonth}× měsíčně v ceně bez doplatku{ct.countsAsLessons > 1 && `, tahle lekce se počítá za ${ct.countsAsLessons}`}.
    </>
  );

  return (
    <section className="bg-forest text-papir">
      <Container className="py-10 sm:py-14">
        <Link href="/rozvrh" className="eyebrow inline-flex items-center gap-2 text-papir/60 hover:text-zlato-light">
          <ArrowLeft className="size-4" /> Zpět na rozvrh
        </Link>
        <div className="mt-8 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <Eyebrow className="text-zlato">{formatDay(s.startsAt)}</Eyebrow>
            {s.badge && s.status !== "cancelled" && (
              <p className="mt-4">
                <span className="inline-flex rounded-full bg-gold px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-les">{s.badge}</span>
              </p>
            )}
            <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-6xl">
              {s.ribbon && <Ribbon className="mr-2 size-[0.9em] align-[-0.1em]" />}
              {ct.name}
            </h1>
            <ul className="mt-8 space-y-3 text-papir/80">
              <li className="flex items-center gap-3"><Clock className="size-5 text-zlato" /> {formatRange(s.startsAt, s.durationMin)} ({s.durationMin} min)</li>
              <li className="flex items-center gap-3"><MapPin className="size-5 text-zlato" /> {s.room ? `${s.room}, ` : ""}{address}</li>
            </ul>
            {s.dropInOnly && !s.isFree && (
              <p className="mt-6 rounded-xl border border-zlato/40 bg-zlato/10 p-4 text-zlato-light">{DROP_IN_ONLY}</p>
            )}
            {entitled && ct.noPass && (
              <p className="mt-6 rounded-xl border border-zlato/40 bg-zlato/10 p-4 text-zlato-light">
                {surcharge > 0 ? (
                  <>
                    Permanentka na tuhle lekci neplatí. Členové mají lekci v ceně členství a doplácí jen{" "}
                    <strong>{formatPrice(surcharge)}</strong>, ostatní zaplatí {ct.noCredits ? "jednorázově" : "kreditem nebo jednorázově"}.{tierNote}
                  </>
                ) : (
                  `Permanentka na tuhle lekci neplatí – zaplatíš ${ct.noCredits ? "jednorázově" : "kreditem nebo jednorázově"}.`
                )}
              </p>
            )}
            {entitled && !ct.noPass && (ct.passEntries > 1 || surcharge > 0 || passSurcharge > 0) && (
              <p className="mt-6 rounded-xl border border-zlato/40 bg-zlato/10 p-4 text-zlato-light">
                {surcharge > 0 && (
                  <>
                    Členové mají lekci v ceně členství a doplácí jen <strong>{formatPrice(surcharge)}</strong>.{tierNote}{" "}
                  </>
                )}
                {passSurcharge > 0 ? (
                  <>
                    S permanentkou se {ct.passEntries > 1 && ct.passEntries < 5 ? "strhnou" : "strhne"} {entriesLabel(ct.passEntries)} a doplácí se{" "}
                    <strong>{formatPrice(passSurcharge)}</strong>.
                  </>
                ) : (
                  ct.passEntries > 1 && `Z permanentky se na tuhle lekci strhnou ${ct.passEntries} vstupy.`
                )}
              </p>
            )}
            {s.note && <p className="mt-6 rounded-xl border border-zlato/40 bg-zlato/10 p-4 text-zlato-light"><Em text={s.note} strongClassName="font-semibold" /></p>}
            <p className="mt-8 max-w-xl leading-relaxed text-papir/70"><Em text={s.description ?? ct.description} strongClassName="font-semibold text-papir" /></p>
            <VideoEmbed url={ct.videoUrl} title={ct.name} className="mt-6 max-w-xl [&_summary]:text-zlato" />
            <p className="eyebrow mt-6 text-papir/50">Úroveň: {ct.level}</p>
            <dl className="mt-8 grid max-w-md grid-cols-3 gap-6 border-t border-zlato/20 pt-6 text-sm">
              <div><dt className="eyebrow text-papir/50">Cena</dt><dd className="mt-1 font-semibold">{s.isFree ? "Zdarma" : s.dropInOnly || ct.noCredits ? "—" : credits(s.creditCost)}</dd></div>
              <div><dt className="eyebrow text-papir/50">Vstup</dt><dd className="mt-1 font-semibold">{s.isFree ? "—" : s.dropInPrice !== null ? formatPrice(s.dropInPrice) : "—"}</dd></div>
              <div><dt className="eyebrow text-papir/50">Místa</dt><dd className="mt-1 font-semibold">{s.status === "cancelled" ? "—" : availabilityText(left, s.capacity)}</dd></div>
            </dl>
            {!s.isFree && priceNoteOn(ct, dateKey(s.startsAt)) && <p className="mt-3 text-sm font-semibold text-zlato-light">{priceNoteOn(ct, dateKey(s.startsAt))}</p>}
          </div>

          <Card className="self-start border-zlato/30 bg-papir text-les">
            {view.lapsedPayBy && (
              <p className="mb-6 rounded-xl border border-chyba/30 bg-chyba/10 p-4 text-sm">
                <strong>Tvoje rezervace propadla.</strong> Platba převodem nedorazila včas (měla dorazit do {formatDateTime(view.lapsedPayBy)}), tak jsme tě z lekce odhlásili.
                Pokud je platba na cestě, nevadí – když bude volno, místo ti vrátíme, jinak ti ji připíšeme jako kredit.
              </p>
            )}
            <BookingPanel
              view={view}
              loggedIn={!!user}
              needsHealth={!!user && !user.healthConfirmedAt}
              studentVerified={isStudent(user)}
              credit={user ? usableCredit(user) : 0}
              card={cardPayments()}
              sessionId={s.id}
              freeIntro={!s.noFreeEntry && !ct.noFreeEntry && !s.dropInOnly}
              dropInOnly={s.dropInOnly}
              preferBundle={balicek === "1"}
              gcal={googleCalendarLink(lessonEvent(s, ct, `${c.raw("site.street")}, ${c.raw("site.city")}`))}
            />
          </Card>
        </div>
      </Container>
    </section>
  );
}

/** „17:00 + 18:00“ */
const bundleTimes = (b: { sessions: { startsAt: Date }[] }) => b.sessions.map((x) => formatTime(x.startsAt)).join(" + ");

function BookingPanel({
  view,
  loggedIn,
  needsHealth,
  studentVerified,
  credit,
  card,
  sessionId,
  freeIntro,
  preferBundle,
  gcal,
  dropInOnly,
}: {
  /** a charity class: only by card or transfer, no waitlist */
  dropInOnly: boolean;
  /** "Student do" still valid – no need to confirm the student drop-in */
  studentVerified: boolean;
  /** usable credit – a surcharge can be paid from it */
  credit: number;
  card: boolean;
  view: NonNullable<Awaited<ReturnType<typeof sessionForUser>>>;
  loggedIn: boolean;
  needsHealth: boolean;
  sessionId: string;
  /** the welcome lesson is free here – not on a special class or one the welcome entry doesn't cover */
  freeIntro: boolean;
  /** came by „Rezervovat výhodně obě lekce“ (?balicek=1) – the bundle is picked */
  preferBundle: boolean;
  gcal: string;
}) {
  const b = view.myBooking;

  if (b && b.status !== "waitlist") {
    const label =
      b.status === "pending_payment" ? "Čeká na platbu" : b.status === "attended" ? "Zúčastnil/a ses" : b.status === "no_show" ? "Nedorazil/a jsi" : "Máš rezervováno";
    const unpaid = b.status === "pending_payment" ? view.unpaid : undefined;
    return (
      <div>
        <Badge tone={b.status === "pending_payment" ? "gold" : "green"}>{label}</Badge>
        {unpaid ? (
          <>
            <h2 className="mt-4 text-2xl font-semibold">Místo ti držíme – zatím není potvrzené</h2>
            {unpaid.provider === "transfer" ? (
              <>
                {unpaid.overdue ? (
                  <p className="mt-2 rounded-xl border border-chyba/30 bg-chyba/10 p-3 text-sm">
                    <strong>Termín platby uplynul.</strong> Zaplať prosím hned – jinak tě z lekce odhlásíme a místo uvolníme pro ostatní.
                  </p>
                ) : (
                  <p className="mt-2 text-les/70">
                    Platbu převodem je nutné uhradit do <strong className="text-les">{unpaid.payBy ? formatDateTime(unpaid.payBy) : "začátku lekce"}</strong>. Jakmile dorazí,
                    místo potvrdíme – uvidíš to tady i v Můj účet. Bez platby tě z lekce odhlásíme.
                  </p>
                )}
                <ButtonLink href={`/platba/prevod?order=${unpaid.id}`} variant="gold" className="mt-5 w-full">Zaplatit – QR kód a údaje</ButtonLink>
              </>
            ) : (
              <p className="mt-2 text-les/70">
                Platba kartou ještě není dokončená. Pokud ji nedokončíš, místo se {unpaid.expiresAt ? `v ${formatDateTime(unpaid.expiresAt)}` : "brzy"} uvolní.
              </p>
            )}
          </>
        ) : (
          <h2 className="mt-4 text-2xl font-semibold">{b.guestName || b.isHold ? "Těšíme se na vás!" : "Těšíme se na tebe!"}</h2>
        )}
        {b.isHold ? <p className="mt-2 text-les/70">Držíš tu {b.seats} {b.seats === 1 ? "místo" : b.seats < 5 ? "místa" : "míst"}.</p> : b.guestName && <p className="mt-2 text-les/70">Rezervace je i pro kamarádku: <strong>{b.guestName}</strong>.</p>}
        {b.surcharge > 0 && !b.surchargePaidAt && view.state !== "cancelled" && <SurchargePay bookingId={b.id} amount={b.surcharge} credit={credit} />}
        {view.state !== "past" && view.state !== "cancelled" && (
          <>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold text-zeme">
              <CalendarPlus className="size-4" />
              <a href={gcal} target="_blank" rel="noreferrer" className="underline underline-offset-4">Google kalendář</a>
              <a href={`/api/kalendar/lekce/${sessionId}`} className="underline underline-offset-4">iPhone, Outlook (.ics)</a>
            </p>
            <p className="mt-1 text-xs text-les/60">
              Nebo si <Link href="/ucet#kalendar" className="underline">přidej všechny lekce najednou</Link> – nové se pak v kalendáři objeví samy.
            </p>
            <ActionForm action={cancelBookingAction} className="mt-6 border-t border-linka/60 pt-6" confirm="Opravdu zrušit rezervaci?">
              <input type="hidden" name="bookingId" value={b.id} />
              <p className="mb-3 text-sm text-les/70">
                {unpaid
                  ? `Nezaplacenou rezervaci můžeš zrušit kdykoli – nic neplatíš.${(unpaid.lessons ?? 1) > 1 ? " Je v balíčku, takže se zruší i ostatní lekce z něj." : ""}`
                  : view.lateCancel
                    ? `Do lekce zbývá méně než ${view.cancellationHours} h – při zrušení vstup${b.surchargePaidAt ? " i doplatek propadají" : " propadá"}.`
                    : `Zrušit můžeš zdarma do ${view.cancellationHours} h před začátkem${b.surcharge > 0 && b.surchargePaidAt ? " – doplatek se ti vrátí jako kredit" : ""}.`}
              </p>
              <SubmitButton variant="danger">Zrušit rezervaci</SubmitButton>
            </ActionForm>
          </>
        )}
      </div>
    );
  }

  if (view.state === "not_open") {
    const now = new Date();
    const member = view.memberOpensAt;
    return (
      <div>
        <h2 className="text-2xl font-semibold">Rezervace</h2>
        <p className="mt-3 text-les/70">
          Rezervace {view.isMemberWindow ? "ti " : ""}bude možná od <strong className="text-les">{endSentence(formatOpens(view.opensAt, true))}</strong>
        </p>
        {member && !view.isMemberWindow && (
          <p className="mt-3 rounded-xl bg-zlato/15 p-4 text-sm">
            {member <= now ? (
              <>Členové s aktivním členstvím si už rezervovat mohou.</>
            ) : (
              <>Členové s aktivním členstvím si mohou rezervovat dřív – už od <strong>{endSentence(formatOpens(member, true))}</strong></>
            )}
            {!loggedIn && <> Jsi člen/ka? <Link href={`/prihlaseni?next=/rozvrh/${sessionId}`} className="underline">Přihlas se.</Link></>}
          </p>
        )}
        <ButtonLink href="/rozvrh" variant="outline" className="mt-6">Jiné lekce</ButtonLink>
      </div>
    );
  }

  if (view.state !== "bookable" && view.state !== "full") {
    return (
      <div>
        <h2 className="text-2xl font-semibold">Rezervace</h2>
        <p className="mt-3 text-les/70">{stateMessage[view.state]}</p>
        <ButtonLink href="/rozvrh" variant="outline" className="mt-6">Jiné lekce</ButtonLink>
      </div>
    );
  }

  if (!loggedIn) {
    const next = encodeURIComponent(`/rozvrh/${sessionId}${preferBundle ? "?balicek=1" : ""}`);
    return (
      <div>
        <h2 className="text-2xl font-semibold">Rezervuj si místo</h2>
        <p className="mt-3 text-les/70">Pro rezervaci se přihlas. Nový? Registrace trvá minutu{freeIntro ? " a první lekce je zdarma" : ""}.</p>
        {view.bundle && (
          <p className="mt-3 rounded-xl bg-zlato/15 p-4 text-sm">
            Jdeš na obě? Po přihlášení si vybereš balíček <strong>{bundleTimes(view.bundle)} za {formatPrice(view.bundle.price)}</strong> – kartou nebo převodem. Členové je mají v ceně.
          </p>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <ButtonLink href={`/prihlaseni?next=${next}`}>Přihlásit se</ButtonLink>
          <ButtonLink href={`/registrace?next=${next}`} variant="outline">Vytvořit účet</ButtonLink>
        </div>
      </div>
    );
  }

  if (view.state === "full") {
    return (
      <div>
        <h2 className="text-2xl font-semibold">{view.heldForOthersUntil ? "Pro členy je teď plno" : "Lekce je plná"}</h2>
        {view.heldForOthersUntil && (
          <p className="mt-3 rounded-xl bg-krem/60 p-3 text-sm text-les/80">
            Jedno místo držíme do {formatDateTime(view.heldForOthersUntil)} pro klienty bez členství, ať si lekci můžou vyzkoušet i nováčci.
            Když ho do té doby nikdo nezabere, dostane ho první z pořadníku.
          </p>
        )}
        {dropInOnly && b?.status !== "waitlist" ? (
          <p className="mt-3 text-les/70">{WAITLIST_DROP_IN_ONLY}</p>
        ) : b?.status === "waitlist" ? (
          <ActionForm action={cancelBookingAction} className="mt-4">
            <input type="hidden" name="bookingId" value={b.id} />
            <p className="text-les/70">Jsi v pořadníku na <strong>{view.waitlistPosition}. místě</strong>. Když se uvolní místo, automaticky tě přihlásíme a strhneme vstup z tvé permanentky/kreditu.</p>
            <SubmitButton variant="outline" className="mt-5">Odejít z pořadníku</SubmitButton>
          </ActionForm>
        ) : (
          <ActionForm action={waitlistAction} className="mt-4">
            <input type="hidden" name="sessionId" value={sessionId} />
            {needsHealth && <div className="mb-4"><HealthCheckbox /></div>}
            <p className="text-les/70">Zapiš se do pořadníku. Jakmile někdo zruší, místo automaticky dostaneš a přijde ti e-mail. Potřebuješ mít kredit, permanentku nebo členství.</p>
            <SubmitButton className="mt-5">Zapsat do pořadníku</SubmitButton>
          </ActionForm>
        )}
      </div>
    );
  }

  // a drop-in is the client's once paid: by card right away, by transfer once the payment is in (within 24 h)
  const payBy = view.transferPayBy;
  const transfer = payBy
    ? `Zaplatíš převodem s QR kódem. Je nutné uhradit ${view.transferPayFull ? `do ${view.cfg.transferHoldHours} hodin (do ${formatDateTime(payBy)})` : `do ${formatDateTime(payBy)}`} – místo potvrdíme, jakmile platba dorazí.`
    : "Zaplatíš převodem s QR kódem. Je nutné uhradit před začátkem lekce – místo potvrdíme, jakmile platba dorazí.";
  const tooLate = !payBy && card ? view.transferTooLate : undefined;
  const options = view.options.flatMap((o) =>
    o.method === "drop_in"
      ? card
        ? [
            { ...o, pay: "card", detail: o.bundle ? `${o.detail} Zaplatíš hned kartou a místa jsou tvoje.` : "Zaplatíš hned kartou a místo je tvoje." },
            { ...o, pay: "transfer", label: `${o.label} – převodem`, detail: o.bundle ? `${o.detail} ${transfer}` : transfer, disabled: o.disabled ?? tooLate },
          ]
        : [{ ...o, pay: "transfer", detail: o.bundle ? `${o.detail} ${transfer}` : transfer }]
      : [{ ...o, pay: "" }],
  );
  const firstEnabled = options.find((o) => !o.disabled);
  // „Rezervovat výhodně obě lekce“ – the bundle by card is picked (when it's offered and can be had)
  const picked = (preferBundle && options.find((o) => o.bundle && !o.disabled)) || firstEnabled;
  // a member came for both: they're in the membership, each booked on its own
  const memberBoth = preferBundle && !!view.bundle && options.some((o) => o.method === "membership" && !o.disabled);
  return (
    // remount on switch so the preselected payment follows the new options
    <ActionForm key={view.withFriend ? "duo" : "solo"} action={bookAction}>
      <input type="hidden" name="sessionId" value={sessionId} />
      {view.canBringFriend && (
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-full border border-linka bg-white/60 p-1 text-center text-sm font-semibold">
          <Link href={`/rozvrh/${sessionId}`} scroll={false} className={cx("rounded-full py-2", !view.withFriend ? "bg-les text-papir" : "text-les/70")}>Jen já</Link>
          <Link href={`/rozvrh/${sessionId}?plus1=1`} scroll={false} className={cx("rounded-full py-2", view.withFriend ? "bg-les text-papir" : "text-les/70")}>+1 kamarádka</Link>
        </div>
      )}
      {view.withFriend && (
        <label className="mb-6 block">
          <span className="text-xs font-semibold uppercase tracking-wider text-les/70">Jméno kamarádky</span>
          <input name="guestName" required maxLength={80} autoComplete="off" className="mt-1 w-full rounded-xl border border-linka bg-white/80 px-4 py-3" />
          <span className="mt-1 block text-xs text-les/50">Rezervujeme 2 místa a zaplatíš za obě. Ve dvou se to lépe táhne!</span>
        </label>
      )}
      <h2 className="text-2xl font-semibold">{view.withFriend ? "Jak zaplatíš za obě místa?" : "Jak chceš zaplatit?"}</h2>
      {memberBoth && view.bundle && (
        <p className="mt-3 rounded-xl bg-zlato/15 p-4 text-sm">
          S členstvím máš obě lekce v ceně, nic neplatíš. Zarezervuj si tuhle a pak i{" "}
          {view.bundle.sessions
            .filter((x) => x.id !== sessionId)
            .map((x, i) => (
              <span key={x.id}>
                {i > 0 && " a "}
                <Link href={`/rozvrh/${x.id}`} className="font-semibold underline">{x.name} v {formatTime(x.startsAt)}</Link>
              </span>
            ))}
          .
        </p>
      )}
      <fieldset className="mt-5 space-y-2">
        <legend className="sr-only">Způsob platby</legend>
        {options.map((o) => {
          const value = `${o.method}:${o.student ? "student" : o.bundle ? "bundle" : (o.entitlementId ?? "")}:${o.pay}`;
          return (
            <label
              key={value}
              className={cx(
                "flex cursor-pointer items-start gap-3 rounded-xl border border-linka bg-white/60 p-4 transition has-[:checked]:border-zlato has-[:checked]:bg-zlato/10",
                o.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <input
                type="radio"
                name="option"
                value={value}
                data-student={o.student ? "" : undefined}
                disabled={!!o.disabled}
                defaultChecked={o === picked}
                className="mt-1 accent-[#674329]"
              />
              <span>
                <span className="block font-semibold">{o.label}</span>
                <span className="block text-sm text-les/60">{o.disabled ?? o.detail}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {options.some((o) => o.student) && !studentVerified && <StudentConfirm text={STUDENT_CONFIRM} />}
      {!firstEnabled && (
        <p className="mt-4 text-sm text-les/70">
          Nemáš čím zaplatit. <Link href="/cenik" className="font-semibold text-zeme underline">Kup si kredit nebo permanentku</Link>.
        </p>
      )}
      {needsHealth && <div className="mt-5"><HealthCheckbox /></div>}
      <SubmitButton variant="gold" className="mt-6 w-full" disabled={!firstEnabled} pendingText="Rezervuji…">
        Rezervovat
      </SubmitButton>
      <p className="mt-3 text-center text-xs text-les/50">Storno zdarma do {view.cancellationHours} h před lekcí.</p>
    </ActionForm>
  );
}
