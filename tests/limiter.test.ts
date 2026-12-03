import { describe, expect, it } from "vitest";
import { slidingWindow } from "@/lib/limiter";

describe("slidingWindow", () => {
  it("allows up to max calls, then refuses without counting the refusals", () => {
    let t = 0;
    const l = slidingWindow(3, 1000, () => t);
    expect([l.take(), l.take(), l.take(), l.take(), l.take()]).toEqual([true, true, true, false, false]);
    expect(l.used()).toBe(3);
  });
  it("frees a slot as the oldest call leaves the window", () => {
    let t = 0;
    const l = slidingWindow(2, 1000, () => t);
    l.take(); // t=0
    t = 400;
    l.take(); // t=400
    t = 999;
    expect(l.take()).toBe(false);
    t = 1000; // the call at t=0 is exactly one window old: gone
    expect(l.take()).toBe(true);
    expect(l.take()).toBe(false);
    t = 1400;
    expect(l.used()).toBe(1);
  });
  it("a limit of zero refuses everything", () => {
    expect(slidingWindow(0, 1000).take()).toBe(false);
  });
});
