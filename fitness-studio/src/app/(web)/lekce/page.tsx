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
            // From md up every card is a subgrid of five rows (picture, text, "Víš, že…?", price, links), so the
            // two cards in a row share the row heights: the boxes, price lines and links sit at the same height,
            // and the shorter card's spare space stays under its text.
            <article key={t.id} className="flex flex-col bg-papir md:row-span-5 md:grid md:grid-rows-subgrid md:gap-0">
              <div>
                {t.imageUrl && (
                  <div className="relative aspect-[16/9] overflow-hidden">
                    <ContentImage src={t.imageUrl} alt={t.name} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
                  </div>
                )}
              </div>
              <div className="px-8 pt-8">
                <p className="eyebrow text-les/50">{String(i + 1).padStart(2, "0")} / {t.level}</p>
                <h2 className="mt-4 flex items-center gap-3 text-3xl font-semibold tracking-tight">
                  <span className="size-3 rounded-full" style={{ background: t.color }} />
                  <Link href={`/lekce/${t.slug}`} className="hover:underline">{t.name}</Link>
                </h2>
                <p className="mt-4 text-les/70"><Em text={t.description} /></p>
                <BenefitList benefits={t.benefits} className="mt-5 text-sm" />
                <VideoEmbed url={t.videoUrl} title={t.name} className="mt-5" />
              </div>
              {/* empty (no facts) it keeps its row but takes no room */}
              <div className="px-8 pt-5 empty:pt-0">
                <FunFactTeaser facts={t.funFacts} href={`/lekce/${t.slug}#vis-ze`} className="h-full" />
              </div>
              <div className="px-8 pt-6">
                <p className="text-sm text-les/60">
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
              </div>
              <p className="flex flex-wrap gap-x-6 gap-y-2 px-8 pb-8 pt-6">
                <Link href={`/lekce/${t.slug}`} className="eyebrow text-zeme underline underline-offset-4 hover:text-les">
                  Víc o lekci →
                </Link>
                <Link href={`/rozvrh?lekce=${t.slug}`} className="eyebrow text-zeme underline underline-offset-4 hover:text-les">
                  Termíny v rozvrhu →
                </Link>
              </p>
            </article>
          ))}
        </div>
      </Container>
    </>
  );
}
