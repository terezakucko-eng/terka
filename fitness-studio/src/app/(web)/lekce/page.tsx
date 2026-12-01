import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { Container, PageHeader } from "@/components/ui";
import { credits, entriesLabel, formatPrice } from "@/lib/money";
import { dateKey, formatDate, pragueLocalToDate } from "@/lib/dates";
import { activeClassTypes, activeProducts } from "@/lib/queries";
import { typeOn } from "@/lib/price-list";
import { getContent } from "@/content";
import { ContentImage } from "@/components/content-image";
import { VideoEmbed } from "@/components/video-embed";
import { BenefitList } from "@/components/benefit-list";
import { FunFactTeaser } from "@/components/fun-facts";
import { Em } from "@/components/em";

export async function generateMetadata(): Promise<Metadata> {
  const names = (await activeClassTypes(await getDb())).map((t) => t.name);
  const list = names.slice(0, 6).join(", ");
  return {
    title: "Skupinové lekce Ostrava",
    description: `Skupinové lekce ve studiu OCTOPUSH v Ostravě${list ? `: ${list}` : ""}. Pro koho jsou, jak probíhají a kolik stojí – rezervace online.`.slice(0, 160),
    keywords: ["skupinové lekce Ostrava", "cvičení Ostrava", ...names.map((n) => `${n} Ostrava`)],
    alternates: { canonical: "/lekce" },
  };
}

export default async function ClassesPage() {
  const db = await getDb();
  const [activeTypes, packs, c] = await Promise.all([activeClassTypes(db), activeProducts(db), getContent()]);
  const types = activeTypes.map((t) => typeOn(t, dateKey(new Date())));
  const hasPass = packs.some((p) => p.kind === "pass");
  return (
    <>
      <PageHeader eyebrow={c("classes.eyebrow")} title={c("classes.title")}>
        <Em text={c("classes.intro")} />
      </PageHeader>
      <Container className="py-12">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-linka/60 bg-linka/60 md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2">
          {types.map((t, i) => (
            <article key={t.id} className="flex flex-col bg-papir">
              {t.imageUrl && (
                <div className="relative aspect-[16/9] overflow-hidden">
                  <ContentImage src={t.imageUrl} alt={t.name} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
                </div>
              )}
              <div className="flex flex-1 flex-col p-8">
              <p className="eyebrow text-les/50">{String(i + 1).padStart(2, "0")} / {t.level}</p>
              <h2 className="mt-4 flex items-center gap-3 text-3xl font-semibold tracking-tight">
                <span className="size-3 rounded-full" style={{ background: t.color }} />
                <Link href={`/lekce/${t.slug}`} className="hover:underline">{t.name}</Link>
              </h2>
              <p className="mt-4 text-les/70"><Em text={t.description} /></p>
              <BenefitList benefits={t.benefits} className="mt-5 text-sm" />
              <FunFactTeaser facts={t.funFacts} href={`/lekce/${t.slug}#vis-ze`} className="mt-5" />
              <VideoEmbed url={t.videoUrl} title={t.name} className="mt-5" />
              {/* the cards in a row are as tall as the tallest – the space goes here, so the price line and links line up */}
              <div className="flex-1" aria-hidden />
              <p className="mt-6 text-sm text-les/60">
                {t.durationMin} min{!t.noCredits && ` · ${credits(t.creditCost)}`}
                {t.dropInPrice !== null && ` · jednorázově ${formatPrice(t.dropInPrice)}`}
                {t.firstVisitPrice !== null && ` · první lekce${t.firstVisitNewOnly ? " pro nováčky" : ""} ${formatPrice(t.firstVisitPrice)}`}
                {t.noPass
                  ? hasPass && " · permanentka neplatí"
                  : (hasPass || t.passEntries > 1) &&
                    ` · permanentka: ${entriesLabel(t.passEntries)}${t.passSurcharge ? ` + doplatek ${formatPrice(t.passSurcharge)}` : ""}`}
                {t.noFreeEntry && (t.passCardEntry ? " · úvodní vstup zdarma neplatí, kartička Pošli to dál ano" : " · úvodní vstup zdarma na tuto lekci neplatí")}
              </p>
              {t.memberSurcharge !== null && t.memberSurcharge > 0 && (
                <p className="mt-1 text-sm text-les/60">
                  Členové doplácí {formatPrice(t.memberSurcharge)} za lekci
                  {t.memberSurchargeFrom && ` od ${formatDate(pragueLocalToDate(t.memberSurchargeFrom))}`}.
                </p>
              )}
              <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
                <Link href={`/lekce/${t.slug}`} className="eyebrow text-zeme underline underline-offset-4 hover:text-les">
                  Víc o lekci →
                </Link>
                <Link href={`/rozvrh?lekce=${t.slug}`} className="eyebrow text-zeme underline underline-offset-4 hover:text-les">
                  Termíny v rozvrhu →
                </Link>
              </p>
              </div>
            </article>
          ))}
        </div>
      </Container>
    </>
  );
}
