import { Lightbulb } from "lucide-react";
import Link from "next/link";
import { czPlural } from "@/lib/countdown";
import { factTeaser, funFactList } from "@/lib/fun-facts";
import { Em } from "@/components/em";

/** „Víš, že…?“ – a few facts about the lesson (studies, the founders' stories), each with its source; nothing when none. */
export function FunFacts({ facts, className = "" }: { facts: string; className?: string }) {
  const list = funFactList(facts);
  if (!list.length) return null;
  return (
    <section aria-labelledby="vis-ze" className={className}>
      <h2 id="vis-ze" className="flex scroll-mt-24 items-center gap-2.5 text-2xl font-semibold">
        <Lightbulb className="size-6 text-zeme" aria-hidden /> Víš, že…?
      </h2>
      {/* on a phone the cards slide sideways (the next one peeks in), from a tablet up they sit side by side */}
      <ul className="-mx-4 mt-5 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
        {list.map((f) => (
          <li key={f.text} className="flex w-[85%] shrink-0 snap-start flex-col rounded-2xl bg-krem/60 p-5 text-les/80 sm:w-auto">
            <p className="flex-1"><Em text={f.text} /></p>
            {f.source && (
              <a href={f.source} target="_blank" rel="noreferrer nofollow" className="mt-3 self-start text-xs text-les/50 underline underline-offset-2 hover:text-les">
                Zdroj
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A peek at the first fact under a lesson's text – the rest is on the lesson page, a tap away. */
export function FunFactTeaser({ facts, href, className = "" }: { facts: string; href: string; className?: string }) {
  const list = funFactList(facts);
  if (!list.length) return null;
  return (
    <Link href={href} className={`group flex flex-col justify-center rounded-2xl bg-krem/60 p-4 text-center text-sm text-les/80 hover:bg-krem ${className}`}>
      <span className="eyebrow flex items-center justify-center gap-1.5 text-zeme">
        <Lightbulb className="size-4" aria-hidden /> Víš, že…?
      </span>
      <span className="mt-2 block"><Em text={factTeaser(list[0].text)} /></span>
      <span className="mt-2 block font-semibold text-zeme group-hover:underline">
        {list.length > 1 ? `${list.length} ${czPlural(list.length, ["zajímavost", "zajímavosti", "zajímavostí"])} o lekci →` : "Číst dál →"}
      </span>
    </Link>
  );
}

