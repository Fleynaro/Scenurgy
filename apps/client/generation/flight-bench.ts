import type { FrameData } from "./gateway";
import type { UploadStats } from "./residency";

/** Optional diagnostics installed before boot by tools/urban-flight. These
 * hooks are synchronous observers, not a second loader or presentation path.
 * Never retain frames, materials or buffers beyond a callback. */
export interface FlightBench {
  readonly atomic: boolean;
  /** @param draws - Number of scene entries before assigning a new finish.
   * @param ctor - Elapsed constructor time, ms. @param setup - Setter time, ms. */
  finish(draws: number, ctor: number, setup: number): void;
  /** @param event - Initial display, incoming complete packet, or publication.
   * @param frame - Live view, never retained. @param stats - Committed stage
   * statistics only. @param triangles - Display lease triangle count. */
  window(
    event: "initial" | "packet" | "commit",
    frame: FrameData,
    stats?: Readonly<UploadStats>,
    triangles?: number,
  ): void;
  /** @param event - The drain, first shader poll or preparation barrier.
   * @param epoch - Worker ticket used to pair these events with a draw. */
  phase(event: "uploaded" | "warm" | "prepared", epoch: number): void;
  /** @param at - Exact queue submission key, not the render completion time.
   * @param epoch - Committed window. @param eye - World coordinates if flying. */
  render(at: number, epoch: number, eye?: readonly number[]): void;
  /** @param at - Submission key for which a nonblocking poll succeeded. */
  readonly gpuReady: (at: number) => void;
  /** Record one constrained movement; charge it once on this tick. */
  clip(): void;
  /** Record a real camera update, including non-rendering updates. */
  tick(): void;
  /** @param reason - Rejected ticket or render failure. */
  fail(reason: string): void;
}

declare global {
  interface Window {
    scenurgyUrbanBench?: FlightBench;
  }
}

// The URL alone cannot switch a normal viewer. Both opt-ins are needed.
export const flightBench =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("urbanBench")
    ? window.scenurgyUrbanBench
    : undefined;
