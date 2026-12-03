/** A sliding-window rate limiter: at most `max` calls in any `windowMs`. The clock can be replaced in tests. */
export function slidingWindow(max: number, windowMs: number, now: () => number = Date.now) {
  let calls: number[] = [];
  return {
    /** Records a call and returns true, or returns false (without recording) when the limit is reached. */
    take(): boolean {
      const t = now();
      calls = calls.filter((c) => t - c < windowMs);
      if (calls.length >= max) return false;
      calls.push(t);
      return true;
    },
    /** Calls still counted in the current window. */
    used(): number {
      const t = now();
      calls = calls.filter((c) => t - c < windowMs);
      return calls.length;
    },
  };
}
