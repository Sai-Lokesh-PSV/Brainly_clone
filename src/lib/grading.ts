/** Pure answer-checking functions. No React, no DOM — fully unit-tested. */

export function normalizeText(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.-]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/[.-]+$/, "")
    .trim()
    .replace(/^(the|a|an) /, "");
}

/** Lower-case with all whitespace removed: for answers that are symbols or code (":", "x=5"). */
function compact(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "").replace(/\.$/, "");
}

export function checkFill(input: string, accepted: string[]): boolean {
  const n = normalizeText(input);
  const c = compact(input);
  if (!c) return false;
  return accepted.some((a) => (n !== "" && normalizeText(a) === n) || compact(a) === c);
}

/** Parses "3.5", "1,000", "1/4", "25%" (→ 25). Returns null if not a number. */
export function parseNumber(input: string): number | null {
  const s = input.trim().replace(/,/g, "").replace(/%$/, "").trim();
  if (!s) return null;
  const frac = s.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  return Number(s);
}

export function checkNumeric(input: string, answer: number, tolerance: number): boolean {
  const n = parseNumber(input);
  if (n === null) return false;
  const tol = Math.max(tolerance, 1e-9 * Math.max(1, Math.abs(answer)));
  return Math.abs(n - answer) <= tol;
}

export function checkMcq(selected: number | null, correctIndex: number): boolean {
  return selected === correctIndex;
}

/** `order` holds indices into the original (correct-order) items array. */
export function checkOrder(order: number[]): boolean {
  return order.every((v, i) => v === i);
}

/** Deterministic shuffle (so server and client render the same), never returning the solved order when avoidable. */
export function seededShuffle(n: number, seed: string): number[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (n > 1 && checkOrder(a)) [a[0], a[1]] = [a[1], a[0]];
  return a;
}
