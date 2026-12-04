/** Most „Víš, že…?“ facts a lesson page shows – a few good ones read better than a wall. */
export const MAX_FUN_FACTS = 3;

export type FunFact = { text: string; source: string | null };

/** "Text | https://…" → the fact and its source (only a web address counts as one). */
function parse(line: string): FunFact {
  const m = line.match(/^(.*?)\s+\|\s+(https?:\/\/\S+)\s*$/);
  return m ? { text: m[1].trim(), source: m[2] } : { text: line, source: null };
}

/** The lines as saved: one fact per line, bullets and blank lines dropped, the same one twice only once. */
export function funFactLines(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of (text ?? "").split(/\r?\n/)) {
    const line = raw.trim().replace(/^(?:[-–•]|\*(?!\*))\s*/, "").trim();
    const key = parse(line).text.toLowerCase();
    if (!line || !key || seen.has(key)) continue;
    seen.add(key);
    out.push(line.slice(0, 600));
    if (out.length === MAX_FUN_FACTS) break;
  }
  return out;
}

/** A lesson's facts to show, each with its source when there is one. */
export const funFactList = (text: string | null | undefined): FunFact[] => funFactLines(text).map(parse);

/**
 * The first sentence of a fact – a teaser that makes you want to read on (lesson cards). Ends with "…" when the
 * fact goes on; a sentence longer than `max` is cut at a word.
 */
export function factTeaser(text: string, max = 140): string {
  // a sentence may end inside the bold marks („**Zumba vznikla omylem.** Mladý…“) or the next one start with them
  const first = text.match(/^.+?[.!?…“”](?:\*\*)?(?=\s+[*A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ„"(])/u)?.[0] ?? text;
  if (first.length <= max) return first.length < text.length ? `${first} …` : first;
  return `${first.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

