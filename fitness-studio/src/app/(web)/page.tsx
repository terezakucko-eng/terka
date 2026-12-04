import { RichText } from "@/components/rich-text";
import { AnimatedOctopus } from "@/components/animated-octopus";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getContent } from "@/content";
import { site } from "@/config/site";
import { getDb } from "@/db";
import { Wordmark } from "@/components/brand";
import { ContentImage } from "@/components/content-image";
import { SessionCard } from "@/components/session-card";
import { ButtonLink, Container, Eyebrow } from "@/components/ui";
import { Values } from "@/components/values";
import { getCurrentUser } from "@/lib/auth";
import { formatDate, formatShortDay } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { activeClassTypes, activeProducts, listSessions, publishedAnnouncements } from "@/lib/queries";
import { FactOfTheDay, type LessonFact } from "@/components/fact-of-the-day";
import { funFactList } from "@/lib/fun-facts";
import { dateKey } from "@/lib/dates";
import { nbsp } from "@/lib/typography";
import { approvedReviews, reviewStats, reviewsLabel } from "@/domain/reviews";
import { opensFor, viewerWindows } from "@/domain/booking";
import { getSettings } from "@/lib/settings";
import { ReviewRating, Stars } from "@/components/stars";
import { ExternalRating } from "@/components/external-rating";
import { AutoplayVideo } from "@/components/autoplay-video";
import { HeroSlides } from "@/components/hero-slides";
import { Em } from "@/components/em";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const db = await getDb();
  const now = new Date();
  const [user, c, upcoming, news, productList, topReviews, stats, lessons] = await Promise.all([
    getCurrentUser(),
    getContent(),
    listSessions(db, now, new Date(now.getTime() + 14 * 86_400_000), { includeCancelled: false }),
    publishedAnnouncements(db),
    activeProducts(db),
    approvedReviews(db, 3),
    reviewStats(db),
    activeClassTypes(db),
  ]);
  // „Víš, že…?“ – every lesson's facts; a different one each day (the same for everyone that day), more on a tap
  const facts: LessonFact[] = lessons.flatMap((t) => funFactList(t.funFacts).map((f) => ({ ...f, lesson: t.name, slug: t.slug })));
  const today = dateKey(now);
  const factStart = facts.length ? (Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)) / 86_400_000) % facts.length : 0;
  const cfg = await getSettings(db);
  const windows = await viewerWindows(db, cfg, user?.id ?? null, now);
  const opens = (s: { startsAt: Date; classTypeId: string }) => opensFor(s, windows.forSession(s), cfg, now);
  const cheapest = productList.find((p) => p.kind === "membership");
  const values = Array.from({ length: 8 }, (_, i) => ({
    title: c(`homeCharacter.v${i + 1}Title`),
    sub: c(`homeCharacter.v${i + 1}Sub`),
  })).filter((v) => v.title);
  const tour = c.raw("homeTour.video").trim();
  // the hero's photos – more than one take turns
  const heroPhotos = (["", "2", "3", "4"] as const)
    .map((n) => ({ src: c.raw(`homeHero.image${n}`).trim(), alt: c(`homeHero.imageAlt${n}`) }))
    .filter((p, i, all) => p.src && all.findIndex((q) => q.src === p.src) === i);
  const steps = [1, 2, 3].map((n) => ({
    title: c(`homeSteps.s${n}Title` as const),
    text: c(`homeSteps.s${n}Text` as const),
  }));

  return (
    <>
      {/* HERO */}
      <section className="bg-forest text-papir">
        <Container className="grid items-center gap-10 py-14 md:grid-cols-[1fr_1.1fr] md:py-8">
          <figure className="order-2 md:order-1">
            <div className="relative aspect-[4/5] overflow-hidden md:aspect-auto md:h-[calc(100svh-9rem)] md:max-h-[720px] md:min-h-[420px]">
              <HeroSlides>
                {heroPhotos.map((p, i) => (
                  <ContentImage key={p.src} src={p.src} alt={p.alt} fill priority={i === 0} sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" />
                ))}
              </HeroSlides>
            </div>
            <figcaption className="eyebrow empty:hidden mt-4 text-papir/60">{c("homeHero.caption")}</figcaption>
          </figure>
          <div className="order-1 text-center md:order-2">
            <p className="eyebrow empty:hidden text-papir/60">{c("homeHero.eyebrow")}</p>
            <AnimatedOctopus className="octo-swim mx-auto mt-10 w-48 sm:w-64 md:mt-6 md:w-40 lg:w-52" />
            <h1 className="mt-8 md:mt-5">
              <Wordmark className="mx-auto w-full max-w-md md:max-w-sm" />
              <span className="sr-only">{site.name}</span>
            </h1>
            <div className="mx-auto mt-6 h-px max-w-md bg-zlato/40" />
            <p className="eyebrow mt-5 text-papir/85">{c("site.tagline")}</p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row md:mt-7">
              <ButtonLink href="/rozvrh" variant="gold">{c("homeHero.ctaPrimary")}</ButtonLink>
              <ButtonLink href={user ? "/ucet" : "/registrace"} variant="outline-light">
                {user ? "Můj účet" : c("homeHero.ctaSecondary")}
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>

      {/* CHARAKTER */}
      <section>
        <Container className="py-16 sm:py-20">
          <Eyebrow className="text-zeme">{c("homeCharacter.eyebrow")}</Eyebrow>
          <div className="mt-6 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <h2 className="text-5xl font-semibold tracking-tight sm:text-7xl">{c("homeCharacter.headline")}</h2>
              <p className="mt-5 max-w-2xl text-lg text-les/70 empty:hidden"><Em text={c("homeCharacter.lead")} /></p>
            </div>
            <p className="eyebrow empty:hidden max-w-xs whitespace-pre-line leading-7 text-les/70">{c("homeCharacter.side")}</p>
          </div>
          <hr className="my-12 border-linka/60" />
          <Values values={values} />
        </Container>
      </section>

      {/* ROZVRH */}
      <section className="border-y border-linka/60 bg-krem/40">
        <Container className="py-16 sm:py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Eyebrow className="text-zeme">{c("homeSchedule.eyebrow")}</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{c("homeSchedule.title")}</h2>
            </div>
            <Link href="/rozvrh" className="eyebrow inline-flex items-center gap-2 text-zeme hover:text-les">
              {c("homeSchedule.link")} <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.slice(0, 8).map((s) => (
              <div key={s.id}>
                <p className="eyebrow mb-2 text-les/50">{formatShortDay(s.startsAt)}</p>
                <SessionCard s={s} opens={opens(s)} />
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* VÍŠ, ŽE…? – zajímavosti o lekcích, ať nezůstanou schované na stránkách lekcí */}
      {facts.length > 0 && (
        <section className="bg-forest">
          <Container className="py-16 sm:py-20">
            <FactOfTheDay facts={facts} start={factStart} />
          </Container>
        </section>
      )}

      {/* GALERIE – čtyři fotky jako čtyři pilíře */}
      <section>
        <Container className="py-16 sm:py-20">
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4">
            {([1, 2, 3, 4] as const).map((n) => (
              <figure key={n}>
                <div className="relative aspect-[3/4] overflow-hidden">
                  <ContentImage
                    src={c(`homeGallery.image${n}`)}
                    alt={c(`homeGallery.alt${n}`)}
                    fill
                    sizes="(min-width: 768px) 25vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="eyebrow empty:hidden mt-4 text-center text-les/70">{c(`homeGallery.caption${n}`)}</figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-14 max-w-2xl text-xl leading-relaxed text-les/85 empty:hidden sm:text-2xl sm:leading-relaxed">
            <Em text={c("site.claim")} />
          </p>
        </Container>
      </section>

      {/* PROHLÍDKA STUDIA – video na výšku, spustí se samo bez zvuku, až k němu návštěvník dojede */}
      {tour && (
        <section className="border-y border-linka/60 bg-krem/40">
          <Container className="grid items-center gap-10 py-16 sm:py-20 md:grid-cols-[1fr_auto] md:gap-16">
            <div className="max-w-xl">
              <Eyebrow className="text-zeme">{c("homeTour.eyebrow")}</Eyebrow>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{c("homeTour.title")}</h2>
              <p className="mt-5 text-lg text-les/70 empty:hidden"><Em text={c("homeTour.text")} /></p>
              <div className="mt-8">
                <ButtonLink href="/rozvrh" variant="gold">{c("homeTour.cta")}</ButtonLink>
              </div>
            </div>
            <div className="w-full md:w-[min(360px,calc(62svh*9/16))]">
              <AutoplayVideo
                src={tour}
                poster={tour.endsWith(".mp4") ? tour.replace(/\.mp4$/, ".jpg") : undefined}
                label="Prohlídka studia OCTOPUSH"
                start="visible"
              />
            </div>
          </Container>
        </section>
      )}

      {/* JAK TO FUNGUJE */}
      <section className="bg-forest text-papir">
        <Container className="py-16 sm:py-20">
          <Eyebrow className="text-zlato">{c("homeSteps.eyebrow")}</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{c("homeSteps.title")}</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={i} className="border-t border-zlato/30 pt-6">
                <span className="text-gold text-5xl font-light">0{i + 1}</span>
                <h3 className="mt-4 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-papir/70"><Em text={s.text} strongClassName="font-semibold text-papir" /></p>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/cenik" variant="gold">
              {c("homeSteps.ctaPricing")} {cheapest ? `· členství od ${formatPrice(cheapest.price)}` : ""}
            </ButtonLink>
            <ButtonLink href="/lekce" variant="outline-light">{c("homeSteps.ctaClasses")}</ButtonLink>
          </div>
        </Container>
      </section>

      {/* RECENZE */}
      {topReviews.length > 0 && (
        <section className="bg-krem/40">
          <Container className="py-16 sm:py-20">
            <Eyebrow className="text-zeme">{c("reviews.eyebrow")}</Eyebrow>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{c("reviews.homeTitle")}</h2>
              <div className="flex flex-col items-start gap-1 text-sm text-les/70 sm:items-end">
                {c("reviews.googleSummary") ? (
                  <ExternalRating kind="google" text={c("reviews.googleSummary")} href={c("site.mapUrl")} />
                ) : stats.count > 1 && (
                  <p className="flex items-center gap-2">
                    <Stars rating={stats.average ?? 0} /> {stats.average?.toLocaleString("cs")} z 5 · {reviewsLabel(stats.count)}
                  </p>
                )}
                {c("reviews.facebookSummary") && <ExternalRating kind="facebook" text={c("reviews.facebookSummary")} href={c("reviews.facebookUrl")} />}
              </div>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {topReviews.map((r) => (
                <figure key={r.id} className="flex flex-col rounded-2xl bg-papir p-6 shadow-sm">
                  <ReviewRating review={r} />
                  <blockquote className="mt-4 line-clamp-[8] flex-1 whitespace-pre-line text-les/85">{nbsp(r.body)}</blockquote>
                  <figcaption className="mt-4 text-sm font-semibold">
                    {r.authorName}
                    {r.source === "google" && <span className="ml-2 text-xs font-normal text-les/50">· Google</span>}
                    {r.source === "facebook" && <span className="ml-2 text-xs font-normal text-les/50">· Facebook</span>}
                  </figcaption>
                </figure>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
              <Link href="/recenze" className="eyebrow text-zeme underline underline-offset-4">
                Všechny recenze a napsat vlastní →
              </Link>
              {c.googleReviewUrl && (
                <a href={c.googleReviewUrl} target="_blank" rel="noopener" className="eyebrow text-zeme underline underline-offset-4">
                  Ohodnotit nás na Googlu ↗
                </a>
              )}
            </div>
          </Container>
        </section>
      )}

      {/* AKTUALITY */}
      {news.length > 0 && (
        <section>
          <Container className="py-16 sm:py-20">
            <Eyebrow className="text-zeme">{c("homeNews.eyebrow")}</Eyebrow>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {news.map((a) => (
                <article key={a.id} className="border-t border-les/80 pt-5">
                  <p className="eyebrow text-les/50">{formatDate(a.createdAt)}</p>
                  <h3 className="mt-2 text-xl font-semibold">{nbsp(a.title)}</h3>
                  <RichText text={a.body} className="mt-2 line-clamp-6 text-les/70" />
                </article>
              ))}
            </div>
            <Link href="/nastenka" className="eyebrow mt-8 inline-block text-zeme underline underline-offset-4">
              Celá nástěnka a reakce →
            </Link>
          </Container>
        </section>
      )}
    </>
  );
}
