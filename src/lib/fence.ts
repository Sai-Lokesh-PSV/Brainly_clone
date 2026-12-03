/** Helpers for putting learner-written text into a prompt as data. */

/** Removes control characters and tidies spaces; keeps newlines. */
export const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").trim();

/**
 * Wraps learner-written text in <tag>…</tag> so Claude treats it as data. Any fence-like tag the learner
 * typed (<learner_…> or </learner_…>) is removed first, so they can't close the fence early and write
 * instructions outside it. Output is cut to `max` characters.
 */
export function fence(tag: string, text: string, max: number): string {
  const safe = clean(text)
    .replace(/<\/?\s*learner_[a-z_]*\s*>/gi, "")
    .slice(0, max);
  return `<${tag}>\n${safe}\n</${tag}>`;
}
