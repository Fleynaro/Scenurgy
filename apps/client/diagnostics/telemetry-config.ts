import type { TelemetryOptions } from "@scenurgy/telemetry";

/**
 * Use the same-origin, narrow dev proxy from both the page and its worker.
 * No collector is contacted unless the trusted build explicitly opts in.
 * @returns Configuration independent of any World or director payload.
 */
export function telemetryOptions(): TelemetryOptions {
  if (import.meta.env.VITE_SCENURGY_OTLP !== "1") return {};
  return { otlpBaseUrl: new URL("/otel", globalThis.location.origin).href };
}
