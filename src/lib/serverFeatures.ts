"use client";

import { useEffect, useState } from "react";

/** What the server can do. On the static build /api doesn't exist, so everything is off. */
export type ServerFeatures = { generation: boolean; hints: boolean };

const OFF: ServerFeatures = { generation: false, hints: false };
let request: Promise<ServerFeatures> | null = null;

/** One /api/health request per page load, shared by every component that asks. */
export function fetchServerFeatures(): Promise<ServerFeatures> {
  request ??= fetch("/api/health/")
    .then((r) => (r.ok ? r.json() : OFF))
    .then((h) => ({ generation: Boolean(h?.generation), hints: Boolean(h?.hints) }))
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
