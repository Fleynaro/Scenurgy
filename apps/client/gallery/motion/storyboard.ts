import type { CameraView } from "../rendering";
import type { Playback } from "./playback";

/** @param duration - Admitted score duration in seconds.
 * @param events - Exact marker times, in any declaration order.
 * @returns Two endpoints and eighteen interior samples. Each interior
 * cell may snap to its closest cue. Half-open cells prevent two labels
 * from repeating a time, even at ties. Reserve the end cells so neither
 * first pose nor final recovery can be lost to a nearby event. */
export function storyboardTimes(
  duration: number,
  events: readonly { time: number }[] = [],
): number[] {
  const last = 19;
  const times = Array.from({ length: last + 1 }, (_, i) => duration * (i / last));
  const errors = new Map<number, number>();
  for (const { time } of events) {
    const slot = Math.round((last * time) / duration);
    if (slot <= 0 || slot >= last) continue;
    const offset = Math.abs(time - duration * (slot / last));
    const best = errors.get(slot) ?? Infinity;
    if (offset < best || (offset === best && time < (times[slot] ?? Infinity))) {
      times[slot] = time;
      errors.set(slot, offset);
    }
  }
  return times;
}

/** @param player - A paused, isolated projection.
 * @param angle - Optional canonical camera to use for every sample.
 * @param progress - Report completed frames; request cancellation between samples.
 * @returns A single 5 × 4 timestamped contact sheet. Every tile is a copy of
 * the painted Babylon framebuffer. Restore the original pose even on failure. */
export async function storyboard(
  player: Playback,
  angle?: CameraView,
  progress?: (count: number) => boolean,
) {
  const { duration, events } = player.draft.request;
  const previous = player.frame.time;
  const sheet = document.createElement("canvas");
  const ctx = sheet.getContext("2d", { alpha: false });
  if (!ctx) throw Error("Cannot create a storyboard.");
  let width = 0,
    height = 0;
  try {
    for (const [i, time] of storyboardTimes(duration, events).entries()) {
      const source = await player.draw(time, i === 0 ? angle : undefined);
      if (i === 0) {
        const scale = Math.min(1, 520 / source.width, 400 / source.height);
        width = Math.round(source.width * scale);
        height = Math.round(source.height * scale);
        sheet.width = width * 5;
        sheet.height = (height + 24) * 4;
        ctx.fillStyle = "#0c161b";
        ctx.fillRect(0, 0, sheet.width, sheet.height);
        ctx.font = "bold 13px monospace";
        ctx.fillStyle = "#c1eadb";
      }
      const x = (i % 5) * width,
        y = Math.floor(i / 5) * (height + 24);
      ctx.drawImage(source, x, y, width - 1, height);
      ctx.fillText(time.toFixed(3) + " s", x + 9, y + height + 17);
      if (progress && !progress(i + 1)) throw Error("Capture cancelled.");
      // Yield to user input during interactive exports. Headless calls reuse the same
      // buffer without depending on compositor cadence or creating 20 PNG encoders.
      if (progress)
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => {
            resolve();
          }),
        );
    }
    return sheet;
  } finally {
    player.seek(previous);
  }
}

/** Opt-in inspection harness. Exposes no installation, fetch or World mutation capability. */
export interface MotionPreview {
  /** @param preset - Stable preset ID. @param provider - Installed provider ID.
   * @returns Sampleable duration in seconds and authored marker times. */
  load(preset: string, provider?: string): Promise<{ duration: number; events: number[] }>;
  /** @param seconds - Exact cursor. @param angle - Optional named camera reset.
   * @returns The latest diagnostics and solved values after the GPU paint. */
  frame(seconds: number, angle?: CameraView): Promise<Playback["frame"]>;
  /** @param angle - Optional named camera reset. @returns PNG data URL. */
  sheet(angle?: CameraView): Promise<string>;
}

declare global {
  interface Window {
    /** Available only in a capture workbench and removed on exit or replacement. */
    motionPreview?: MotionPreview;
  }
}
