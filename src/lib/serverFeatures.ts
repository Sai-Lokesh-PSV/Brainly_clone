"use client";

import { useEffect, useState } from "react";

/** What the server can do right now: both features need Claude (the CLI or an API key). */
export type ServerFeatures = { generation: boolean; hints: boolean; custom: boolean };

const OFF: ServerFeatures = { generation: false, hints: false, custom: false };
let request: Promise<ServerFeatures> | null = null;

/** One /api/health request per page load, shared by every component that asks. */
export function fetchServerFeatures(): Promise<ServerFeatures> {
  request ??= fetch("/api/health/")
    .then((r) => (r.ok ? r.json() : OFF))
    .then((h) => ({ generation: Boolean(h?.generation), hints: Boolean(h?.hints), custom: Boolean(h?.custom) }))
    .catch(() => OFF);
  return request;
}

export function useServerFeatures(): ServerFeatures {
  const [features, setFeatures] = useState<ServerFeatures>(OFF);
  useEffect(() => {
    let live = true;
    fetchServerFeatures().then((f) => live && setFeatures(f));
    return () => {
      live = false;
    };
  }, []);
  return features;
}
