import { formatEventWhen } from "@/lib/dates";
import { sessionOf } from "@/lib/spots";

/** One event in the pop-up: its name (the button text), where it leads and its picture. */
export type PopupEventInput = { label: string; url: string; image: string };
export type PopupEvent = PopupEventInput & { when?: string; left?: number };

/**
 * Three pictures and three buttons make the pop-up a list of event cards. A card
 * leading to one class (/rozvrh/…) shows its date and time, and its free places
 * when asked to. Once that class has started or been cancelled, its card drops out
 * by itself. `starts` is null when the classes couldn't be looked up: then
 * all the cards stay, just without the dates.
 */
export function popupEvents(
  events: PopupEventInput[],
  starts: Map<string, Date> | null,
  left: Map<string, number>,
): PopupEvent[] {
  return events
    .filter((e) => e.label && e.url && e.image)
    .flatMap((e) => {
      const id = sessionOf(e.url);
      if (!id || !starts) return [{ ...e, left: id ? left.get(id) : undefined }];
      const at = starts.get(id);
      return at ? [{ ...e, when: formatEventWhen(at), left: left.get(id) }] : [];
    });
}
