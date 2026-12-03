import { categoryKey } from "@/lib/categories";
import type { Category } from "@/lib/schema";
import { CategoryGlyph } from "./CategoryGlyph";

/**
 * The picture for a course: the subject's tint with a notebook dot grid, a big faint glyph and a small
 * glyph tile. Purely decorative (the course name is next to it).
 */
export function CourseCover({ category, height = 112, className = "" }: { category: Category; height?: number; className?: string }) {
  return (
    <div data-cat={categoryKey(category)} aria-hidden className={`dots relative overflow-hidden bg-cat-soft text-cat ${className}`} style={{ height }}>
      <CategoryGlyph category={category} size={height * 1.35} strokeWidth={1} className="absolute -right-3 -bottom-5 rotate-[-8deg] opacity-[0.22]" />
      <div className="absolute bottom-3.5 left-5 flex h-11 w-11 items-center justify-center rounded-[11px] border border-cat/30 bg-surface shadow-[0_2px_0_color-mix(in_srgb,var(--cat)_25%,transparent)]">
        <CategoryGlyph category={category} size={24} />
      </div>
    </div>
  );
}
