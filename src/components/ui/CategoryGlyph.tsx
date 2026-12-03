import type { Category } from "@/lib/schema";

/** One simple stroke glyph per subject. Drawn inline so it works offline and takes the subject colour. */
const PATHS: Record<Category, React.ReactNode> = {
  Math: (
    <>
      <path d="M4 7h8M8 3v8" />
      <path d="M14 7h6" />
      <path d="M4 14l6 6M10 14l-6 6" />
      <path d="M14 17h6" />
      <circle cx="17" cy="14" r=".7" fill="currentColor" />
      <circle cx="17" cy="20" r=".7" fill="currentColor" />
    </>
  ),
  Science: (
    <>
      <path d="M9 3h6M10 3v6l-5 9a2 2 0 001.8 3h10.4a2 2 0 001.8-3l-5-9V3" />
      <path d="M7.5 14.5h9" />
      <circle cx="11" cy="17.5" r=".6" fill="currentColor" />
      <circle cx="14" cy="16.5" r=".6" fill="currentColor" />
    </>
  ),
  Health: (
    <>
      <path d="M12 20s-7-4.4-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.6-7 10-7 10z" />
      <path d="M8 12h2l1.5-3 2 5 1.5-2h1" />
    </>
  ),
  Money: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.5v11" />
      <path d="M14.8 9.4c-.5-1-1.5-1.6-2.8-1.6-1.6 0-2.7.8-2.7 2s1.1 1.7 2.7 2.1 2.7.9 2.7 2.1-1.1 2-2.7 2c-1.3 0-2.3-.6-2.8-1.6" />
    </>
  ),
  Computing: (
    <>
      <path d="M8 8l-4 4 4 4" />
      <path d="M16 8l4 4-4 4" />
      <path d="M13.5 6l-3 12" />
    </>
  ),
  "Everyday skills": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z" />
    </>
  ),
  "Arts & history": (
    <>
      <path d="M3 9l9-5 9 5" />
      <path d="M5 9v9M9.5 9v9M14.5 9v9M19 9v9" />
      <path d="M3 20.5h18" />
    </>
  ),
};

export function CategoryGlyph({ category, size = 24, strokeWidth = 1.75, className }: { category: Category; size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      {PATHS[category]}
    </svg>
  );
}
