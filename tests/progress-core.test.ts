import { describe, expect, it } from "vitest";
import { summarize } from "@/lib/progress-core";

const lessons = ["a", "b", "c", "d"].map((id) => ({ id, title: `Lesson ${id}` }));

describe("summarize", () => {
  it("a new course points at the first lesson", () => {
    expect(summarize(lessons, [])).toEqual({ total: 4, done: 0, pct: 0, state: "new", next: { id: "a", title: "Lesson a", position: 1 } });
  });
  it("an active course points at the first lesson not done, even when done out of order", () => {
    const s = summarize(lessons, ["a", "c"]);
    expect([s.done, s.pct, s.state, s.next?.id, s.next?.position]).toEqual([2, 50, "active", "b", 2]);
  });
  it("a finished course has no next lesson", () => {
    const s = summarize(lessons, ["a", "b", "c", "d"]);
    expect([s.state, s.pct, s.next]).toEqual(["complete", 100, undefined]);
  });
  it("ignores ids that aren't in the course, so stale saves can't overshoot", () => {
    const s = summarize(lessons, ["a", "gone", "other-course-lesson", "a"]);
    expect([s.done, s.pct, s.state]).toEqual([1, 25, "active"]);
    expect(summarize(lessons, ["x", "y", "z", "w", "v"]).state).toBe("new");
  });
  it("an empty course is new, with nothing next and no division by zero", () => {
    expect(summarize([], ["a"])).toEqual({ total: 0, done: 0, pct: 0, state: "new", next: undefined });
  });
  it("rounds the percentage", () => {
    expect(summarize([...lessons, { id: "e", title: "e" }, { id: "f", title: "f" }], ["a"]).pct).toBe(17);
  });
});
