/**
 * Prepares lesson markdown for remark-math.
 *
 * remark-math treats any two "$" as an inline formula, so a sentence with two prices
 * ("rent was $500 and food $220") turns into garbled math. We apply Pandoc's rules for
 * inline math instead: the opening "$" must be followed by a non-space character, and the
 * closing "$" must be preceded by a non-space character and not be followed by a digit.
 * Any "$" that doesn't open a valid pair is a currency sign and gets escaped as "\$".
 *
 * Display math ($$…$$), code spans and code blocks are left untouched.
 */
export function escapeCurrency(md: string): string {
  // Split out fenced code blocks and inline code so we never touch them.
  const parts = md.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g);
  return parts.map((part, i) => (i % 2 === 1 ? part : escapeInText(part))).join("");
}

function escapeInText(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      out += ch + text[i + 1]; // keep existing escapes, including "\$"
      i += 2;
      continue;
    }
    if (ch !== "$") {
      out += ch;
      i++;
      continue;
    }
    if (text[i + 1] === "$") {
      // Display math: copy through to the closing "$$" unchanged.
      const end = text.indexOf("$$", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      out += text.slice(i, stop);
      i = stop;
      continue;
    }
    const close = findCloser(text, i);
    if (close === -1) {
      out += "\\$"; // a currency sign
      i++;
    } else {
      out += text.slice(i, close + 1); // a real formula
      i = close + 1;
    }
  }
  return out;
}

/** Index of the "$" that closes an inline formula opened at `open`, or -1 if it isn't one. */
function findCloser(text: string, open: number): number {
  const first = text[open + 1];
  if (first === undefined || /\s/.test(first)) return -1;
  for (let j = open + 1; j < text.length; j++) {
    const c = text[j];
    if (c === "\\") {
      j++;
      continue;
    }
    if (c === "\n" && text[j + 1] === "\n") return -1; // formulas don't span paragraphs
    if (c === "$") {
      const before = text[j - 1];
      const after = text[j + 1];
      if (/\s/.test(before) || (after !== undefined && /\d/.test(after))) return -1;
      return j;
    }
  }
  return -1;
}
