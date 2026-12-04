import { REMEMBER, isOver, plannedShows } from "./rotation";

/**
 * The pop-up shows once per content version; with a repeat weekday it comes back
 * on that day (once that day) even for visitors who closed it before.
 */

const DAYS: [string, number][] = [["po", 1], ["ut", 2], ["st", 3], ["ct", 4], ["pa", 5], ["so", 6], ["ne", 0]];

/** "středa", "ve středu", "St" → 3 (JS weekday, 0 = Sunday); anything else → null. */
export function weekdayIndex(text: string): number | null {
  const s = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/^ve?\s+/, "");
  if (!s) return null;
  return DAYS.find(([p]) => s.startsWith(p))?.[1] ?? null;
}

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Seen = { id: string; on: string | null };

/** The closed versions the browser remembers – older visits stored one version, or just its id. */
function seenList(stored: string | null): Seen[] {
  if (!stored) return [];
  try {
    const v: unknown = JSON.parse(stored);
    const list = Array.isArray(v) ? v : [v];
    const out = list.flatMap((x) =>
      x && typeof x === "object" && typeof (x as Seen).id === "string" ? [{ id: (x as Seen).id, on: (x as Seen).on ?? null }] : [],
    );
    if (out.length > 0 || Array.isArray(v)) return out;
  } catch {}
  return [{ id: stored, on: null }];
}

/** What the browser remembers after closing: this version and the day, plus the last few closed before. */
export function seenValue(id: string, now = new Date(), stored: string | null = null) {
  const rest = seenList(stored).filter((s) => s.id !== id);
  return JSON.stringify([{ id, on: localDay(now) }, ...rest].slice(0, REMEMBER));
}

/** Should the pop-up show, given what the browser remembers? Two pop-ups taking turns are each closed once. */
export function popupDue(stored: string | null, id: string, repeatDay: number | null, now = new Date()) {
  const seen = seenList(stored).find((s) => s.id === id);
  if (!seen) return true;
  return repeatDay !== null && now.getDay() === repeatDay && seen.on !== localDay(now);
}

/**
 * Which pop-up shows today: the next one (Další vyskakovací okno) from its date on, else the current one.
 * With „Střídat po dnech“ the two take turns while both run (see plannedShows).
 */
export function popupSlot(
  next: { title: string; from: string; alternate?: string; until?: string },
  today: string,
  current?: { title: string; until: string },
): "popup" | "popupNext" {
  return plannedShows(
    { filled: next.title.trim() !== "", from: next.from, alternate: next.alternate, until: next.until },
    today,
    current && { filled: current.title.trim() !== "", until: current.until },
  )
    ? "popupNext"
    : "popup";
}

/** The pop-up has ended (its "until" day is over). */
export const popupOver = isOver;
