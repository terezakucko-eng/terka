import { REMEMBER, plannedShows } from "./rotation";

/** Cookie remembering the closed promo bar – read on the server, so a closed bar never flashes. */
export const PROMO_COOKIE = "octopush-promo-closed";

/**
 * Which bar shows today: the planned one (Další akční lišta) from its date on, else the current one.
 * With „Střídat po dnech“ the two take turns while both run (see plannedShows).
 */
export function barSlot(
  next: { text: string; from: string; alternate?: string; until?: string },
  today: string,
  current?: { text: string; until: string },
): "promoBar" | "promoBarNext" {
  return plannedShows(
    { filled: next.text.trim() !== "", from: next.from, alternate: next.alternate, until: next.until },
    today,
    current && { filled: current.text.trim() !== "", until: current.until },
  )
    ? "promoBarNext"
    : "promoBar";
}

/** The bars closed in this browser (the cookie keeps the last few, dot-separated). */
export const closedBars = (cookie: string | undefined) => (cookie ?? "").split(".").filter(Boolean);

/** The cookie value after closing bar `id` – the last few closed, so two bars taking turns are each closed once. */
export const closeBar = (cookie: string | undefined, id: string) => [id, ...closedBars(cookie).filter((x) => x !== id)].slice(0, REMEMBER).join(".");

/** Short, cookie-safe fingerprint of the bar's text + end date (a new text shows again). */
export function promoId(text: string) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
