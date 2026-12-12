import type { CameraView } from "../rendering";
import type { Playback } from "./playback";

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
  const { duration } = player.draft.request;
  const previous = player.frame.time;
  const sheet = document.createElement("canvas");
  const ctx = sheet.getContext("2d", { alpha: false });
  if (!ctx) throw Error("Cannot create a storyboard.");
  let width = 0,
    height = 0;
  try {
    for (let i = 0; i < 20; i++) {
      const time = duration * (i / 19);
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
