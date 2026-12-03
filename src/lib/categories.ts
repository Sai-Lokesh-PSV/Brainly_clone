import type { Category } from "./schema";

/** The key used in CSS (`[data-cat="math"]`) for a category's colour. */
export const CATEGORY_KEY: Record<Category, string> = {
  Math: "math",
  Science: "science",
  Health: "health",
  Money: "money",
  Computing: "computing",
  "Everyday skills": "everyday",
  "Arts & history": "arts",
};

export const categoryKey = (c: Category | string): string => CATEGORY_KEY[c as Category] ?? "math";
