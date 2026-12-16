import type { AssetRig, GalleryMesh, MotionFrame, MotionProvider, MotionRequest } from "@scenurgy/asset-sdk";
import type { CameraView, MotionLayer, Viewer } from "../rendering";
import { previewMotion } from "../preview-motion";
import { prepareSeatedHandContact, seatedContactScene } from "./seat-support";
import type { GallerySession } from "../session";

/** A draft is untrusted until the installed provider validates every field. */
export interface Draft {
  readonly provider: MotionProvider;
  readonly request: MotionRequest;
  readonly preset: string;
}

/** @param error - Rejected payload or failed frame. @returns Bounded diagnostic for the editor. */
export function reason(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 360) : "Could not preview this motion.";
}

/** @param time - Requested cursor, in seconds. @param duration - Positive length of score.
 * @returns Absolute time with endpoints preserved. Manual seeks never wrap. */
function clamp(time: number, duration: number) {
  if (!Number.isFinite(time)) throw Error("Expected finite seconds.");
  return Math.max(0, Math.min(time, duration));
}

/** An absolute-time projection, valid only for one rig generation. The RAF clock
 * is optional. Stepping, scrubbing and contact sheets run the same sampling path. */
export class Playback {
  readonly layer: MotionLayer;
  readonly program: ReturnType<typeof previewMotion>;
  readonly survey: readonly MotionFrame[];
  private readonly read: (time: number) => MotionFrame;
  frame: MotionFrame;
  /** Last measured single-cursor sample plus skin update in milliseconds, excluding GPU draw. */
  cost = 0;
  /** Observed interval between foreground animation callbacks, in seconds. */
  interval = 0;
  private disposed = false;
  private readonly listeners = new Set<() => void>();

  /** @param viewer - Retained gallery scene.
   * @param rig - Current topology, including any edited proportions.
   * @param session - Owner of worker scheduling and cancellation.
   * @param draft - Complete provider-admitted requirements.
   * @param time - Starting cursor, in seconds.
   * @param tight - Reserve no space inside the canvas for overlaid toolbars. */
  constructor(
    readonly viewer: Viewer,
    readonly rig: AssetRig,
    session: GallerySession,
    readonly draft: Draft,
    time: number,
    tight: boolean,
    surfaces: readonly GalleryMesh[] = [],
  ) {
    const { provider, request } = draft;
    this.program = previewMotion(session, provider, rig, request);
    const contact = prepareSeatedHandContact(request, rig, surfaces);
    this.read = contact ? (t) => contact(this.program,t) : (t) => this.program.sample(t);
    try {
      // Bound the framing survey independently of duration and play rate.
      this.survey = Array.from({ length: 11 }, (_, i) =>
        this.read(request.duration * (i / 10)),
      );
      this.frame = this.read(clamp(time, request.duration));
      this.layer = viewer.motion(seatedContactScene(request), this.survey, tight);
      try {
        this.layer.show(this.frame);
      } catch (error) {
        this.layer.dispose();
        throw error;
      }
    } catch (error) {
      this.program.dispose();
      throw error;
    }
  }
  /** @param seconds - Time in seconds on this score's own clock.
   * @returns Sample installed on every participant, including props and facial channels. */
  seek(seconds: number): MotionFrame {
    if (this.disposed) throw Error("Preview has been replaced.");
    const start = performance.now();
    const sample = this.read(clamp(seconds, this.draft.request.duration));
    this.layer.show(sample);
    this.frame = sample;
    this.cost = performance.now() - start;
    for (const paint of this.listeners) paint();
    return sample;
  }
  /** @param paint - Cheap DOM updates, with no React reconciliation per sample.
   * @returns Release this listener. */
  watch(paint: () => void) {
    this.listeners.add(paint);
    paint();
    return () => {
      this.listeners.delete(paint);
    };
  }
  /** @param rate - Positive time multiplier.
   * @param loop - Wrap or stop at the final frame.
   * @param stop - Reached endpoint or failed to display another frame.
   * @returns Stop now. Ignore hidden time, sample once after a dropped frame and
   * never spin through a backlog of skipped visual frames or historical events. */
  play(rate: number, loop: boolean, stop: (message?: string) => void) {
    let previous = 0,
      cursor = this.frame.time;
    const reset = () => {
      previous = 0;
    };
    const tick = (now: number) => {
      if (this.disposed) return;
      try {
        if (previous && !document.hidden) {
          this.interval = (now - previous) / 1000;
          const next = cursor + this.interval * rate;
          const duration = this.draft.request.duration;
          cursor = loop ? next % duration : Math.min(next, duration);
          // Quantize display samples only. Accumulate elapsed time separately to avoid
          // stalling at low speeds or introducing a frame-rate-dependent clock.
          const sample = cursor === duration ? duration : Math.floor(cursor * 30) / 30;
          if (sample !== this.frame.time) this.seek(sample);
          if (!loop && next >= duration) {
            stop();
            return;
          }
        }
        previous = now;
        id = requestAnimationFrame(tick);
      } catch (error) {
        stop(reason(error));
      }
    };
    let id = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", reset);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", reset);
    };
  }

  /** @param time - Exact cursor in seconds.
   * @param angle - Optional camera reset. Omit to retain the user's orbit.
   * @returns The live painted canvas. Copy its pixels before another seek. */
  async draw(time: number, angle?: CameraView) {
    this.seek(time);
    if (angle) this.viewer.camera(angle);
    const canvas = await this.viewer.draw();
    if (this.disposed) throw Error("Capture interrupted.");
    return canvas;
  }
  /** Retire both visual and worker leases. No manual clip controls survive inside this layer. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.clear();
    this.layer.dispose();
    this.program.dispose();
  }
}
