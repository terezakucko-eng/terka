import Link from "next/link";
import { cookies } from "next/headers";
import { PROMO_COOKIE, barSlot, closedBars, promoId } from "@/lib/promo";
import { getContent } from "@/content";
import { dateKey } from "@/lib/dates";
import { PromoBarShell } from "./promo-bar-shell";
import { getDb } from "@/db";
import { seatsLeft } from "@/domain/booking";
import { isYes, sessionOf, spotsHint } from "@/lib/spots";
import { inFinalStretch, upcomingDeadlines } from "@/lib/countdown";
import { Countdown } from "./countdown";
import { Em } from "@/components/em";

/** Thin announcement bar above the menu, edited in Obsah webu → Akční lišta. */
export async function PromoBar() {
  const c = await getContent();
  // the planned bar (Další akční lišta) takes over from its date – or takes turns with this one day by day
  const s = barSlot(
    { text: c("promoBarNext.text"), from: c("promoBarNext.from"), alternate: c("promoBarNext.alternate"), until: c("promoBarNext.until") },
    dateKey(new Date()),
    { text: c("promoBar.text"), until: c("promoBar.until") },
  );
  const text = c(`${s}.text`).trim();
  const until = c(`${s}.until`).trim();
  if (!text || (/^\d{4}-\d{2}-\d{2}$/.test(until) && dateKey(new Date()) > until)) return null;
  // a live countdown to the end of the offer (seconds ticking) – only the ends still ahead go to the browser
  const deadlines = upcomingDeadlines(c(`${s}.countdown`));
  // its last days the bar lights up – and shows once more to those who closed it before
  const final = inFinalStretch(deadlines);
  const id = promoId(`${text}|${until}${final ? "|final" : ""}`);
  if (closedBars((await cookies()).get(PROMO_COOKIE)?.value).includes(id)) return null;
  const url = c(`${s}.linkUrl`).trim();
  const label = c(`${s}.linkLabel`).trim();
  const external = /^https?:\/\//.test(url);
  // a second offer in the same bar (two events at once) – a quieter outlined button
  const url2 = c(`${s}.linkUrl2`).trim();
  const label2 = c(`${s}.linkLabel2`).trim();
  // a link to one class can say how many places are left – counted on every view, so it stays true
  const session = isYes(c(`${s}.showSpots`)) ? sessionOf(url) : undefined;
  const left = session ? (await seatsLeft(await getDb(), [session]).catch(() => new Map<string, number>())).get(session) : undefined;
  return (
    <PromoBarShell id={id} festive={final}>
      <span className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        <span className="font-semibold"><Em text={text} strongClassName="font-extrabold" /></span>
        {deadlines.length > 0 && <Countdown deadlines={deadlines} variant="bar" light={final} />}
        {left !== undefined && (
          <span className={left <= 4 ? `rounded-full px-2.5 py-0.5 text-xs font-bold ${final ? "bg-papir text-chyba" : "bg-chyba text-white"}` : "text-xs font-semibold"}>
            {left <= 4 && left > 0 ? "🔥 " : ""}{spotsHint(left)}
          </span>
        )}
        {url && label && (
          <Link
            href={url}
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
            className={`inline-flex animate-[cta_2.4s_ease-in-out_infinite] items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider shadow-md ${
              final ? "bg-gold text-les hover:brightness-105" : "bg-les text-papir hover:bg-les/90"
            }`}
          >
            {left === 0 ? "Zapsat se do pořadníku" : label} →
          </Link>
        )}
        {url2 && label2 && (
          <Link
            href={url2}
            {...(/^https?:\/\//.test(url2) ? { target: "_blank", rel: "noreferrer" } : {})}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-4 py-1 text-xs font-bold uppercase tracking-wider ${
              final ? "border-gold text-papir hover:bg-white/10" : "border-les text-les hover:bg-les/10"
            }`}
          >
            {label2} →
          </Link>
        )}
      </span>
    </PromoBarShell>
  );
}
