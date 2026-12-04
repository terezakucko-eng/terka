"use client";

import { useState } from "react";
import Link from "next/link";
import { Lightbulb, RefreshCw } from "lucide-react";
import { Em } from "@/components/em";

export type LessonFact = { text: string; source: string | null; lesson: string; slug: string };

/**
 * „Víš, že…?“ on the home page: one fact about the lessons a day (the same for everyone that day), and a button
 * for another one – so the stories don't stay hidden at the bottom of the lesson pages.
 */
export function FactOfTheDay({ facts, start }: { facts: LessonFact[]; start: number }) {
  const [i, setI] = useState(start);
  if (!facts.length) return null;
  const f = facts[((i % facts.length) + facts.length) % facts.length];
  return (
    <div className="rounded-3xl bg-papir p-7 shadow-[0_20px_50px_-30px_rgba(21,26,19,.45)] sm:p-10">
      <p className="eyebrow flex items-center gap-2 text-zeme">
        <Lightbulb className="size-5" aria-hidden /> Víš, že…?
      </p>
      <p className="mt-4 text-xl leading-relaxed text-les sm:text-2xl sm:leading-relaxed" aria-live="polite">
        <Em text={f.text} strongClassName="font-semibold" />
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href={`/lekce/${f.slug}#vis-ze`} className="eyebrow inline-flex items-center gap-2 text-zeme underline underline-offset-4 hover:text-les">
          Víc o lekci {f.lesson} →
        </Link>
        {facts.length > 1 && (
          <button
            type="button"
            onClick={() => setI((n) => n + 1)}
            className="eyebrow inline-flex items-center gap-2 rounded-full border border-les/20 px-4 py-2 text-les/80 hover:border-les hover:text-les"
          >
            <RefreshCw className="size-4" aria-hidden /> Další zajímavost
          </button>
        )}
        {f.source && (
          <a href={f.source} target="_blank" rel="noreferrer nofollow" className="text-xs text-les/50 underline underline-offset-2 hover:text-les">
            Zdroj
          </a>
        )}
      </div>
    </div>
  );
}
