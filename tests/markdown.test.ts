import { describe, expect, it } from "vitest";
import { escapeCurrency } from "@/lib/markdown";

describe("escapeCurrency", () => {
  it("keeps real inline and display formulas", () => {
    expect(escapeCurrency("So $2 \\times 2 = 4$ outcomes.")).toBe("So $2 \\times 2 = 4$ outcomes.");
    expect(escapeCurrency("$P(\\text{red}) = \\frac{3}{4}$")).toBe("$P(\\text{red}) = \\frac{3}{4}$");
    expect(escapeCurrency("$900 + 400 = 1{,}300$ total")).toBe("$900 + 400 = 1{,}300$ total");
    expect(escapeCurrency("$$\\frac{a}{b}$$")).toBe("$$\\frac{a}{b}$$");
  });

  it("escapes prices so two prices don't become one formula", () => {
    expect(escapeCurrency("Rent was $500. Food went from $220 to $150.")).toBe("Rent was \\$500. Food went from \\$220 to \\$150.");
    expect(escapeCurrency("about $340–$360 a month")).toBe("about \\$340–\\$360 a month");
    expect(escapeCurrency("| Rent | $800 | $800 |")).toBe("| Rent | \\$800 | \\$800 |");
    expect(escapeCurrency("over by +$60 (")).toBe("over by +\\$60 (");
  });

  it("handles prices and a formula in the same sentence", () => {
    expect(escapeCurrency("Spend $50 less: $980 - 50 = 930$.")).toBe("Spend \\$50 less: $980 - 50 = 930$.");
  });

  it("leaves code and existing escapes alone", () => {
    expect(escapeCurrency("Run `echo $HOME $PATH` now")).toBe("Run `echo $HOME $PATH` now");
    expect(escapeCurrency("```\nprint('$5 and $6')\n```")).toBe("```\nprint('$5 and $6')\n```");
    expect(escapeCurrency("costs \\$5")).toBe("costs \\$5");
  });

  it("does not let a formula cross a paragraph break", () => {
    expect(escapeCurrency("Price $5\n\nand x$")).toBe("Price \\$5\n\nand x\\$");
  });
});
