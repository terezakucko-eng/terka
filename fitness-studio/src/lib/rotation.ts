const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const dayNo = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86_400_000;

/** Its "until" day (2026-12-31) is over; no date = never ends. */
export const isOver = (until: string, today: string) => isDate(until.trim()) && today > until.trim();

/**
 * Does the planned one (Další vyskakovací okno / Další akční lišta) show today instead of the current one?
 * From its date on it takes over. With „Střídat po dnech“ (ano) the two take turns while both run – the
 * planned one on its first day, the current one the day after, and so on; once one has ended, the other
 * shows every day.
 */
export function plannedShows(
  next: { filled: boolean; from: string; alternate?: string; until?: string },
  today: string,
  current?: { filled: boolean; until: string },
): boolean {
  const from = next.from.trim();
  if (!(next.filled && isDate(from) && today >= from)) return false;
  const currentOn = !!current?.filled && !isOver(current.until, today);
  if (!/^\s*ano\b/i.test(next.alternate ?? "") || !currentOn) return true;
  if (isOver(next.until ?? "", today)) return false;
  return (dayNo(today) - dayNo(from)) % 2 === 0;
}

/** What the browser remembers of closed pop-ups / bars: the last few, so two taking turns are each closed once. */
export const REMEMBER = 6;
