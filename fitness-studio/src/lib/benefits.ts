/** Most points a lesson shows under "Co ti lekce dá" – a short list reads better than a wall of text. */
export const MAX_BENEFITS = 6;

/**
 * A lesson's benefits as a list: one per line, bullets ("-", "•", "*", "–") and blank lines dropped (a leading **bold**
 * is kept),
 * the same point twice only once.
 */
export function benefitList(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of (text ?? "").split(/\r?\n/)) {
    const b = line.trim().replace(/^(?:[-–•]|\*(?!\*))\s*/, "").trim();
    if (!b || seen.has(b.toLowerCase())) continue;
    seen.add(b.toLowerCase());
    out.push(b.slice(0, 120));
    if (out.length === MAX_BENEFITS) break;
  }
  return out;
}
