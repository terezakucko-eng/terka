import Link from "next/link";
import type { ScheduleItem } from "@/lib/queries";
import { formatOpens, formatRange } from "@/lib/dates";
import { Badge, cx } from "./ui";
import { CharityBadge, Ribbon } from "./ribbon";

/**
 * Clients see only how busy a class is, never the exact numbers. "Last spots"
 * only makes sense for group classes – an individual session (1–2 people) is
 * simply free or taken.
 */
export function availabilityText(left: number, capacity: number) {
  if (capacity <= 2) return left > 0 ? "Volno" : "Obsazeno";
  if (left <= 0) return "Obsazeno (náhradníci)";
  if (left === 1) return "Poslední 1 místo";
  if (left === 2) return "Poslední 2 místa";
  return "Volno";
}

export function spotsLabel(s: ScheduleItem, now = new Date()) {
  if (s.status === "cancelled") return { text: "Zrušeno", tone: "red" as const };
  if (s.startsAt <= now) return { text: "Proběhlo", tone: "neutral" as const };
  const left = s.capacity - s.occupied;
  const text = availabilityText(left, s.capacity);
  const tone = left <= 0 ? "red" : left <= 2 && s.capacity > 2 ? "gold" : "green";
  return { text, tone: tone as "red" | "gold" | "green" };
}

const myLabel: Record<string, string> = {
  confirmed: "Rezervováno",
  pending_payment: "Čeká na platbu",
  waitlist: "V pořadníku",
  attended: "Byl/a jsi",
  no_show: "Nedorazil/a",
};

/** `opens`: the class is beyond this viewer's booking window – show when booking opens instead. */
export function SessionCard({
  s,
  compact,
  opens,
  href,
}: {
  s: ScheduleItem;
  compact?: boolean;
  opens?: { at: Date; membersNow: boolean } | null;
  /** where the card leads (admin: the class detail) – default the public class page */
  href?: string;
}) {
  const spots = spotsLabel(s);
  const past = s.startsAt <= new Date() || s.status === "cancelled";
  return (
    <Link
      href={href ?? `/rozvrh/${s.id}`}
      className={cx(
        "group block rounded-2xl border border-linka/60 bg-white/60 p-4 transition hover:-translate-y-0.5 hover:border-zlato hover:shadow-[0_12px_30px_-18px_rgba(21,26,19,.5)]",
        past && "opacity-55",
        s.myStatus && "border-zlato bg-zlato/10",
      )}
      style={{ borderLeftWidth: 4, borderLeftColor: s.classType.color }}
    >
      <p className="text-xs font-semibold tabular-nums text-les/60">
        {formatRange(s.startsAt, s.durationMin)}
      </p>
      <p className={cx("mt-1 font-semibold leading-tight", !compact && "text-lg")}>
        {s.ribbon && <Ribbon className="mr-1 size-[1.05em] align-[-0.15em]" />}
        {s.classType.name}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {s.myStatus ? (
          <Badge tone="dark">{myLabel[s.myStatus] ?? s.myStatus}</Badge>
        ) : opens ? (
          opens.membersNow ? (
            // two lines, so a narrow card doesn't break it mid-phrase
            <span className="rounded-xl bg-krem/70 px-2.5 py-1 text-[0.72rem] font-semibold leading-snug text-les">
              <span className="block">Pro členy už{"\u00a0"}teď</span>
              <span className="block font-normal">ostatní od{"\u00a0"}{formatOpens(opens.at)}</span>
            </span>
          ) : (
            <Badge>Rezervace možná od{"\u00a0"}{formatOpens(opens.at)}</Badge>
          )
        ) : (
          <Badge tone={spots.tone}>{spots.text}</Badge>
        )}
        {s.classType.level && s.classType.level !== "Pro všechny" && s.status !== "cancelled" && <Badge>{s.classType.level}</Badge>}
        {s.isFree && s.status !== "cancelled" && <Badge tone="gold">Zdarma</Badge>}
        {s.ribbon && s.status !== "cancelled" && <CharityBadge />}
        {s.badge && s.status !== "cancelled" && <Badge tone="solid">{s.badge}</Badge>}
      </div>
    </Link>
  );
}
