import { formatEventWhen } from "@/lib/dates";
import { sessionOf } from "@/lib/spots";

/** One event in the pop-up: its button (a call to come), where it leads, its picture and what it gives you. */
export type PopupEventInput = { label: string; url: string; image: string; benefit?: string };
export type PopupEvent = PopupEventInput & { name?: string; when?: string; left?: number };

/**
 * Three pictures and three buttons make the pop-up a list of event cards. A card
 * leading to one class (/rozvrh/…) shows its name and date from the schedule (and
 * its free places when asked to); the button text is the call to come. Once that
 * class has started or been cancelled, its card drops out by itself. `sessions`
 * is null when the classes couldn't be looked up: then all the cards stay, just
 * with the button alone.
 */
export function popupEvents(
  events: PopupEventInput[],
  sessions: Map<string, { startsAt: Date; name: string }> | null,
  left: Map<string, number>,
): PopupEvent[] {
  return events
    .filter((e) => e.label && e.url && e.image)
    .flatMap((e) => {
      const id = sessionOf(e.url);
      if (!id || !sessions) return [{ ...e, left: id ? left.get(id) : undefined }];
      const s = sessions.get(id);
      return s ? [{ ...e, name: s.name, when: formatEventWhen(s.startsAt), left: left.get(id) }] : [];
    });
}
