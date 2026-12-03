import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { buttonClass } from "@/components/ui/Button";
import { CategoryGlyph } from "@/components/ui/CategoryGlyph";
import { Eyebrow } from "@/components/ui/Eyebrow";

export const metadata = { title: "Page not found · Learn Anything" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 py-20 text-center sm:px-8 sm:py-28">
        <div data-cat="everyday" className="dots mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-cat-soft text-cat">
          <CategoryGlyph category="Everyday skills" size={52} strokeWidth={1.5} />
        </div>
        <div className="mt-8">
          <Eyebrow>Error 404</Eyebrow>
        </div>
        <h1 className="mt-3 font-display text-[44px] leading-[1.05] font-normal tracking-[-0.025em] sm:text-[56px]">
          We can&apos;t find <em className="mark-hl">that page.</em>
        </h1>
        <p className="mx-auto mt-5 max-w-md text-lg leading-relaxed text-muted">
          The course or lesson you&apos;re looking for isn&apos;t here. It may have been renamed or removed.
        </p>
        <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className={buttonClass()}>
            Browse courses →
          </Link>
        </div>
      </main>
    </>
  );
}
