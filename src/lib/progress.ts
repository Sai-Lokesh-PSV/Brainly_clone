"use client";

/** Per-viewer progress in localStorage. Every access is guarded: storage may be blocked. */

const KEY = "learn-anything:progress:v1";

type Progress = Record<string, string[]>; // courseSlug -> completed lesson ids

function read(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Progress) : {};
  } catch {
    return {};
  }
}

function write(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    window.dispatchEvent(new Event("progress-change"));
  } catch {
    /* ignore */
  }
}

export function getCompleted(courseSlug: string): string[] {
  return read()[courseSlug] ?? [];
}

export function markCompleted(courseSlug: string, lessonId: string) {
  const p = read();
  const set = new Set(p[courseSlug] ?? []);
  set.add(lessonId);
  p[courseSlug] = [...set];
  write(p);
}

export function resetCourse(courseSlug: string) {
  const p = read();
  delete p[courseSlug];
  write(p);
}
