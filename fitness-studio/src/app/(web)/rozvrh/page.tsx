import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDb } from "@/db";
import { SessionCard } from "@/components/session-card";
import { Container, Empty, PageHeader, cx } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import {
  WEEKDAYS,
  addDays,
  dateKey,
  formatShortDay,
  isDateKey,
  mondayOf,
  pragueLocalToDate,
} from "@/lib/dates";
import { activeClassTypes, earlyOpenSessions, lastEarlyOpenStart, listSessions, upcomingForType } from "@/lib/queries";
import { getContent } from "@/content";
import { getSettings } from "@/lib/settings";
import { opensFor, viewerWindows, windowEnd, windowOf } from "@/domain/booking";

export const metadata: Metadata = {
  title: "Rozvrh a rezervace",
  description: "Aktuální rozvrh lekcí studia OCTOPUSH v Ostravě. Podívej se na volná místa a rezervuj si lekci online během pár vteřin.",
  alternates: { canonical: "/rozvrh" },
};

const short = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", timeZone: "UTC" });
const keyToUtc = (k: string) => new Date(`${k}T12:00:00Z`);

export default async function SchedulePage({ searchParams }: PageProps<"/rozvrh">) {
  const sp = await searchParams;
  const today = dateKey(new Date());
  let monday = mondayOf(isDateKey(sp.tyden) ? sp.tyden : today);
  const lekce = typeof sp.lekce === "string" ? sp.lekce : undefined;

  const db = await getDb();
  const [user, c] = await Promise.all([getCurrentUser(), getContent()]);
  const [types, cfg] = await Promise.all([activeClassTypes(db), getSettings(db)]);
  const filter = types.find((t) => t.slug === lekce);
  const now = new Date();
  const windows = await viewerWindows(db, cfg, user?.id ?? null, now);
  // Classes are visible only as far ahead as anyone (members) can book them –
  // a membership with a class included (Členství Reformer) sees that class a week further.
  const memberHorizon = windowEnd(windowOf(cfg, true), now);
  const horizon = new Date(Math.max(+memberHorizon, +windowEnd(windows.widest, now)));
  // came for one lesson (e.g. „Termíny v rozvrhu“ on its page) and this week has none of it: open the week of its next class
  if (filter && !isDateKey(sp.tyden)) {
    const [next] = await upcomingForType(db, filter.id, now, Math.max(1, Math.ceil((+memberHorizon - +now) / 86_400_000)));
    if (next && dateKey(next.startsAt) >= addDays(monday, 7)) monday = mondayOf(dateKey(next.startsAt));
  }
  // …except a class opened early (brunch, event) – it shows up and its week can be browsed
  const early = await lastEarlyOpenStart(db, horizon, now);
  const lastDay = dateKey(new Date(Math.max(horizon.getTime() - 1, early?.getTime() ?? 0)));
  const hasNextWeek = addDays(monday, 7) <= lastDay;
  // clients see only what's still ahead: no cancelled and no finished classes
  const sessions = (
    await listSessions(db, pragueLocalToDate(monday), pragueLocalToDate(addDays(monday, 7)), {
      classTypeId: filter?.id,
      userId: user?.id,
      includeCancelled: false,
    })
  ).filter(
    (s) =>
      +s.startsAt + s.durationMin * 60_000 > +now &&
      (s.startsAt < memberHorizon ||
        s.startsAt < windowEnd(windows.forSession(s), now) ||
        (s.bookingOpensAt !== null && s.bookingOpensAt <= now)),
  );

  // events opened early (Reformer special…) further ahead than this week – shown up front
  const ahead = (await earlyOpenSessions(db, pragueLocalToDate(addDays(monday, 7)), now, { classTypeId: filter?.id, userId: user?.id })).filter(
    (s) => s.startsAt >= memberHorizon,
  );

  // beyond this viewer's window (non-members see what members can already book) → "Rezervace od …"
  const opens = (s: (typeof sessions)[number]) => opensFor(s, windows.forSession(s), cfg, now);

  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDay = new Map(days.map((d) => [d, sessions.filter((s) => dateKey(s.startsAt) === d)]));
  const q = (week: string, slug?: string) =>
    `/rozvrh?${new URLSearchParams({ tyden: week, ...(slug ? { lekce: slug } : {}) })}`;

  return (
    <>
      <PageHeader eyebrow={c("schedule.eyebrow")} title={c("schedule.title")}>
        {c("schedule.intro")}
      </PageHeader>
      <Container className="py-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Link aria-label="Předchozí týden" href={q(addDays(monday, -7), lekce)} className="flex size-10 items-center justify-center rounded-full border border-linka hover:border-les">
              <ChevronLeft className="size-5" />
            </Link>
            <p className="min-w-44 text-center font-semibold tabular-nums">
              {short.format(keyToUtc(monday))} – {short.format(keyToUtc(addDays(monday, 6)))}
            </p>
            {hasNextWeek ? (
              <Link aria-label="Další týden" href={q(addDays(monday, 7), lekce)} className="flex size-10 items-center justify-center rounded-full border border-linka hover:border-les">
                <ChevronRight className="size-5" />
              </Link>
            ) : (
              <span aria-hidden className="flex size-10 items-center justify-center rounded-full border border-linka/40 text-les/25">
                <ChevronRight className="size-5" />
              </span>
            )}
            {monday !== mondayOf(today) && (
              <Link href={q(today, lekce)} className="eyebrow ml-2 text-zeme underline underline-offset-4">
                Dnes
              </Link>
            )}
          </div>
          <nav className="flex flex-wrap gap-2" aria-label="Filtr lekcí">
            <Link href={q(monday)} className={chip(!filter)}>Vše</Link>
            {types.map((t) => (
              <Link key={t.id} href={q(monday, t.slug)} className={chip(filter?.id === t.id)}>
                <span className="size-2 rounded-full" style={{ background: t.color }} />
                {t.name}
              </Link>
            ))}
          </nav>
        </div>

        {ahead.length > 0 && (
          <section aria-label="Přihlašování už běží" className="mt-8 rounded-2xl border border-zlato/60 bg-zlato/10 p-5">
            <p className="eyebrow text-zeme">Přihlašování už běží</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ahead.map((s) => (
                <div key={s.id}>
                  <p className="eyebrow mb-2 text-les/60">{formatShortDay(s.startsAt)}</p>
                  <SessionCard s={s} opens={opens(s)} />
                </div>
              ))}
            </div>
          </section>
        )}

        {sessions.length === 0 ? (
          <div className="mt-10">
            <Empty>{c("schedule.empty")}</Empty>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-7 lg:gap-3">
            {days.map((d, i) => {
              const list = byDay.get(d) ?? [];
              const isToday = d === today;
              return (
                <section key={d} className={cx(list.length === 0 && "hidden lg:block")}>
                  <h2 className={cx("mb-3 border-b pb-2", isToday ? "border-zlato" : "border-linka/60")}>
                    <span className="eyebrow block">{WEEKDAYS[i]}</span>
                    <span className={cx("text-sm tabular-nums", isToday ? "font-bold text-zeme" : "text-les/50")}>
                      {short.format(keyToUtc(d))}
                      {isToday && " · dnes"}
                    </span>
                  </h2>
                  <div className="space-y-2">
                    {list.map((s) => (
                      <SessionCard key={s.id} s={s} compact opens={opens(s)} />
                    ))}
                    {list.length === 0 && <p className="text-xs text-les/40">—</p>}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </Container>
    </>
  );
}

function chip(active: boolean) {
  return cx(
    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
    active ? "border-les bg-les text-papir" : "border-linka text-les/70 hover:border-les",
  );
}
