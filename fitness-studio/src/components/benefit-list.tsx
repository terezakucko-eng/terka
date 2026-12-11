import { Check } from "lucide-react";
import { benefitList } from "@/lib/benefits";
import { Em } from "@/components/em";

/** "Co ti lekce dá": a lesson's benefits as a short checked list – nothing when the lesson has none. */
export function BenefitList({ benefits, title, className = "" }: { benefits: string; title?: string; className?: string }) {
  const list = benefitList(benefits);
  if (!list.length) return null;
  return (
    <div className={className}>
      {title && <p className="eyebrow text-zeme">{title}</p>}
      <ul className={`space-y-2 text-les/80 ${title ? "mt-3" : ""}`} aria-label={title ?? "Co ti lekce dá"}>
        {list.map((b) => (
          <li key={b} className="flex gap-2.5">
            <Check className="mt-[0.2em] size-[1.1em] shrink-0 text-zeme" aria-hidden />
            <span><Em text={b} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
