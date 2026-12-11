import Link from "next/link";
import { getContent } from "@/content";
import { getDb } from "@/db";
import { seatsLeft, upcomingSessions } from "@/domain/booking";
import { dateKey } from "@/lib/dates";
import { popupOver, popupSlot, weekdayIndex } from "@/lib/popup-seen";
import { isYes, sessionOf, spotsHint } from "@/lib/spots";
import { inFinalStretch, upcomingDeadlines } from "@/lib/countdown";
import { popupEvents } from "@/lib/popup-events";
import { ContentImage } from "./content-image";
import { Countdown } from "./countdown";
import { PopupShell } from "./popup-shell";
import { Em } from "@/components/em";


/**
 * One-off announcement window, edited in Obsah webu → Vyskakovací okno. The next one
 * (Další vyskakovací okno) takes its place from its date on, so it can be prepared ahead.
 */
export async function Popup() {
  const c = await getContent();
  const today = dateKey(new Date());
  const s = popupSlot(
    { title: c("popupNext.title"), from: c("popupNext.from"), alternate: c("popupNext.alternate"), until: c("popupNext.until") },
    today,
    { title: c("popup.title"), until: c("popup.until") },
  );
  const title = c(`${s}.title`).trim();
  const until = c(`${s}.until`).trim();
  if (!title || popupOver(until, today)) return null;
  const text = c(`${s}.text`).trim();
  // a live countdown to the end of the offer (seconds ticking); after one end the next one takes over
  const countdownText = c(`${s}.countdown`).trim();
  const deadlines = upcomingDeadlines(countdownText);
  // the offer's last days: the countdown sits on a festive red band – and the pop-up shows once more to those who closed it
  const final = inFinalStretch(deadlines);
  const countdown = deadlines.length > 0 && <Countdown deadlines={deadlines} variant="tiles" light={final} />;
  const image = c(`${s}.image`).trim();
  // a poster's text is too small on a phone – a portrait version shows there instead
  const imageMobile = image ? c(`${s}.imageMobile`).trim() : "";
  // two offers, two pictures side by side – each one leads where its button does
  const image2 = image ? c(`${s}.image2`).trim() : "";
  // three events – a third picture turns the pop-up into a list of cards (picture, date, free places)
  const image3 = image2 ? c(`${s}.image3`).trim() : "";
  const url = c(`${s}.buttonUrl`).trim();
  const buttons = [
    { label: c(`${s}.buttonLabel`).trim(), url },
    { label: c(`${s}.buttonLabel2`).trim(), url: c(`${s}.buttonUrl2`).trim() },
  ].filter((b) => b.label && b.url);
  // a featured offer over the whole width above the others (e.g. both lessons at a better price) – they get smaller then
  const top = { label: c(`${s}.buttonLabel3`).trim(), url: c(`${s}.buttonUrl3`).trim() };
  const third = top.label && top.url ? top : null;
  // with three pictures the third button is the third event's card, not the featured one above
  const trio = !!image3 && buttons.length === 2 && !!third;
  const featured = trio ? null : third;
  const benefit = (n: string) => c(`${s}.benefit${n}`).trim();
  const cards =
    trio && third
      ? [
          { ...buttons[0], image, benefit: benefit("") },
          { ...buttons[1], image: image2, benefit: benefit("2") },
          { ...third, image: image3, benefit: benefit("3") },
        ]
      : [];
  // a button leading to a class can show how many spots are left – live, so "last spots" is always true
  const showSpots = isYes(c(`${s}.showSpots`));
  const sessionIds = (trio ? cards : buttons).map((b) => sessionOf(b.url)).filter((id): id is string => !!id);
  const ids = showSpots ? sessionIds : [];
  const none = new Map<string, number>();
  // the pop-up is on every page – a hiccup here must not take the site down
  const [left, sessions] = await Promise.all([
    ids.length > 0 ? getDb().then((db) => seatsLeft(db, ids)).catch(() => none) : none,
    trio && sessionIds.length > 0 ? getDb().then((db) => upcomingSessions(db, sessionIds)).catch(() => null) : null,
  ]);
  const events = popupEvents(cards, sessions, left);
  const rowButtons = trio ? [] : buttons;
  const linkProps = (href: string) => ({
    href,
    "data-popup-close": true,
    ...(/^https?:\/\//.test(href) ? { target: "_blank", rel: "noreferrer" } : {}),
  });
  const first = left.get(sessionOf(rowButtons[0]?.url ?? "") ?? "");
  // two classes to choose from (17:00 / 18:00), or two offers with a picture each, are equal choices – same size, both with the arrow
  const equal = rowButtons.length > 1 && (!!image2 || rowButtons.every((b) => !!sessionOf(b.url)));
  // a finished poster says it all – without text only the (clickable) picture and the buttons show
  const imageOnly = !trio && !!image && !text;
  const big =
    "bg-gold inline-flex animate-[cta_2.4s_ease-in-out_infinite] items-center justify-center gap-2 rounded-full px-7 py-4 text-center text-sm font-bold uppercase tracking-[0.14em] text-les shadow-[0_10px_28px_-10px_rgba(103,67,41,.7)]";
  const pair = image2 && !trio && (
    <div className="grid grid-cols-2 gap-1">
      {[image, image2].map((src, i) => {
        const pic = (
          <div className="relative aspect-square overflow-hidden sm:aspect-[4/3]">
            <ContentImage src={src} alt={buttons[i]?.label || title} fill sizes="(min-width: 640px) 24rem, 50vw" className="object-cover" />
          </div>
        );
        return buttons[i] ? (
          <Link key={src + i} {...linkProps(buttons[i].url)} className="block">
            {pic}
          </Link>
        ) : (
          <div key={src + i}>{pic}</div>
        );
      })}
    </div>
  );
  // under two pictures: two equal buttons, each under its picture
  const pairButton =
    "bg-gold inline-flex h-full animate-[cta_2.4s_ease-in-out_infinite] items-center justify-center gap-1.5 rounded-full px-3 py-3.5 text-center text-xs font-bold uppercase tracking-[0.1em] text-les shadow-[0_10px_28px_-10px_rgba(103,67,41,.7)] sm:text-sm";
  const buttonRow = (rowButtons.length > 0 || featured) && (
    <div className={imageOnly ? "flex flex-col gap-2 p-4 sm:p-5" : "mt-6 flex flex-col gap-2"}>
      {featured && (
        <Link {...linkProps(featured.url)} className={big}>
          {featured.label}
          <span aria-hidden>→</span>
        </Link>
      )}
      <div className={pair ? "grid grid-cols-2 gap-2" : "flex flex-col gap-2 sm:flex-row"}>
      {rowButtons.map((b, i) => {
        const n = left.get(sessionOf(b.url) ?? "");
        const primary = !featured && (i === 0 || equal);
        return (
          <div key={b.url + b.label} className="flex flex-1 flex-col items-stretch gap-1.5">
            <Link
              {...linkProps(b.url)}
              className={
                pair
                  ? pairButton
                  : primary
                    ? big
                    : "bg-gold inline-flex items-center justify-center rounded-full px-6 py-3 text-center text-xs font-semibold uppercase tracking-[0.15em] text-les"
              }
            >
              {b.label}
              {primary && <span aria-hidden>→</span>}
            </Link>
            {n !== undefined && (
              <span
                className={
                  n <= 4
                    ? "self-center rounded-full bg-chyba/10 px-3 py-1 text-center text-sm font-bold text-chyba"
                    : "text-center text-xs font-semibold text-les/60"
                }
              >
                {n > 0 && n <= 4 ? "🔥 " : ""}
                {spotsHint(n)}
              </span>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
  // three events, one card each: picture, date and time, name, what it gives you and a call to come – the whole card leads to the event
  const eventList = events.length > 0 && (
    <ul className="mt-6 flex flex-col gap-3">
      {events.map((e) => (
        <li key={e.url + e.label}>
          <Link
            {...linkProps(e.url)}
            className="group flex items-center gap-4 rounded-2xl bg-white/70 p-2 pr-3 shadow-[0_8px_24px_-14px_rgba(103,67,41,.55)] ring-1 ring-les/10 transition hover:bg-white hover:ring-2 hover:ring-gold"
          >
            <div className="relative size-20 shrink-0 overflow-hidden rounded-xl sm:size-24">
              <ContentImage src={e.image} alt="" fill sizes="6rem" className="object-cover" markClassName="right-1 bottom-1 w-7 sm:w-8" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col items-start">
              {e.when && <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-les/55">{e.when}</p>}
              {e.name && <p className="mt-0.5 text-lg font-semibold leading-snug">{e.name}</p>}
              {e.benefit && (
                <p className="mt-0.5 text-[13px] leading-snug text-les/70">
                  <Em text={e.benefit} />
                </p>
              )}
              {e.left !== undefined && (
                <p className={e.left <= 4 ? "mt-0.5 text-xs font-bold text-chyba" : "mt-0.5 text-xs font-semibold text-les/60"}>
                  {e.left > 0 && e.left <= 4 ? "🔥 " : ""}
                  {spotsHint(e.left)}
                </p>
              )}
              <span className="bg-gold mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-les shadow-[0_8px_20px_-10px_rgba(103,67,41,.7)] transition group-hover:brightness-105">
                {e.left === 0 ? "Zapsat se do pořadníku" : e.label}
                <span aria-hidden className="transition group-hover:translate-x-0.5">→</span>
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
  const picture = (
    <>
      {imageMobile && (
        <div className="relative aspect-[4/5] overflow-hidden sm:hidden">
          <ContentImage src={imageMobile} alt={title} fill sizes="100vw" className="object-cover" />
        </div>
      )}
      <div className={imageMobile ? "relative hidden aspect-[16/9] overflow-hidden sm:block" : "relative aspect-[16/9] overflow-hidden"}>
        <ContentImage src={image} alt={title} fill sizes="(min-width: 640px) 48rem, 100vw" className="object-cover" />
      </div>
    </>
  );
  return (
    <PopupShell
      id={`${title}|${text}|${image}${image2 ? `+${image2}` : ""}${image3 ? `+${image3}` : ""}|${until}|${[third, ...buttons].flatMap((b) => (b ? [b.label] : [])).join("|")}${cards.some((e) => e.benefit) ? `|${cards.map((e) => e.benefit).join("|")}` : ""}${countdownText ? `|${countdownText}` : ""}${final ? "|final" : ""}`}
      wide={imageOnly}
      repeatDay={weekdayIndex(c(`${s}.repeatDay`))}
    >
      {pair ||
        (image &&
          !trio &&
          (url && buttons.length < 2 ? (
            // the picture is usually the poster itself – a tap on it does what the button does
            <Link {...linkProps(url)} className="block">
              {picture}
            </Link>
          ) : (
            picture
          )))}
      {imageOnly ? (
        <>
          <h2 className="sr-only">{title}</h2>
          {countdown && <div className={final ? "bg-festive px-4 py-4 sm:px-5 sm:py-5" : "px-4 pt-4 sm:px-5 sm:pt-5"}>{countdown}</div>}
          {buttonRow}
        </>
      ) : (
        <div className="p-7 sm:p-8">
          {final && countdown && (
            <div className="bg-festive -mx-7 -mt-7 mb-6 px-7 pb-6 pt-7 sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-8">
              <div className="pr-8">{countdown}</div>
            </div>
          )}
          {/* the live count up top, so it's the first thing read */}
          {first !== undefined && first <= 4 && (
            <p className="mb-3 inline-flex rounded-full bg-chyba/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-chyba">🔥 {spotsHint(first)}</p>
          )}
          {!final && countdown && <div className="mb-5 pr-8">{countdown}</div>}
          <h2 className="pr-8 text-2xl font-semibold tracking-tight">{title}</h2>
          {text && <p className="mt-3 whitespace-pre-line text-les/75"><Em text={text} /></p>}
          {trio ? eventList : buttonRow}
        </div>
      )}
    </PopupShell>
  );
}
