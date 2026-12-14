/** Opt-in bounded trace shared with the Playwright diagnostic. No observers,
 * per-frame logging, GPU readbacks, or persistent storage on the normal path. */
export interface Sample {
  event: string;
  at: number;
  [key: string]: string | number;
}

function attach() {
  if (typeof window === "undefined") return;
  const query = new URLSearchParams(location.search);
  const mode = query.get("flightProfile");
  if (mode !== "base" && mode !== "buffered") return;
  const rows: Sample[] = [];
  const profile = {
    mode,
    warm: mode === "buffered" && query.get("flightWarm") === "1",
    rows,
    push(event: string, data: Record<string, number | string>) {
      if (rows.length < 24_000) rows.push({ event, ...data, at: performance.now() });
    },
  };
  Object.assign(window, { scenurgyFlight: profile });
  return profile;
}
export const flightProfile = attach();
