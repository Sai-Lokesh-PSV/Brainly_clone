import Link from "next/link";
import { HeaderNav } from "./HeaderNav";
import { LogoMark } from "./ui/icons";

/** Site header used by catalog and course pages (lessons use a focused header instead). */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-ground/85 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8" aria-label="Main">
        <Link href="/" className="flex items-center gap-2 font-display text-[18px] font-semibold tracking-[-0.01em] whitespace-nowrap text-ink sm:gap-2.5 sm:text-[21px]">
          <LogoMark />
          <span>
            Learn <em className="font-normal">Anything</em>
          </span>
        </Link>
        <HeaderNav />
      </nav>
    </header>
  );
}
