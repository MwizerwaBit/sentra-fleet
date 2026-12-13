/** Server facts the UI needs once (e.g. map-data credits). Loaded once per session. */
import { useEffect, useState } from "react";
import { api } from "./api";

let cached: Promise<{ placeAttribution: string | null }> | null = null;

export function usePlaceAttribution(): string | null {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    cached ??= api.meta().catch(() => ({ placeAttribution: null }));
    cached.then((m) => setText(m.placeAttribution));
  }, []);
  return text;
}
