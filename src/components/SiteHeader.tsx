import Link from "next/link";
import { LogoMark } from "./ui/icons";

/** Site header used by catalog and course pages (lessons use a focused header instead). */
export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-5 py-[18px] sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 font-display text-[21px] font-semibold tracking-[-0.01em] text-ink">
          <LogoMark />
          <span>
            Learn <em className="font-normal">Anything</em>
          </span>
        </Link>
        <span className="hidden font-mono text-xs uppercase tracking-[0.08em] text-muted sm:inline">Learn by doing</span>
      </nav>
    </header>
  );
}
