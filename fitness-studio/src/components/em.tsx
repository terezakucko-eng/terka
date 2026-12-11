import { Fragment } from "react";
import { nbsp } from "@/lib/typography";
import { stripEm } from "@/lib/em";

/**
 * A plain text with the important words in bold: **takhle** → <strong>. Typography (non-breaking spaces) applied;
 * a lone, unpaired ** is dropped rather than shown.
 */
export function Em({ text, strongClassName = "font-semibold text-les" }: { text: string | null | undefined; strongClassName?: string }) {
  if (!text) return null;
  const parts = nbsp(text).split(/\*\*([^*]+?)\*\*/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <strong key={i} className={strongClassName}>
            {p}
          </strong>
        ) : (
          <Fragment key={i}>{stripEm(p)}</Fragment>
        ),
      )}
    </>
  );
}
