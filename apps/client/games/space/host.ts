import type { SpaceRequest } from "../space-launch";
import { assembleOnce } from "../worker-assembly";
import type { Response } from "./fleet.worker";
import { fly } from "./session";
import type { DriveReadout } from "./flight-motion";
import type { FlightScheme } from "./scheme";
export type SpaceAction =
  | "forward" | "rollLeft" | "rollRight" | "boost" | "autoRoll" | "brake" | "fire";
export interface SpaceHandle {
  pause(value: boolean): void;
  reset(): void;
  cycleCamera(): void;
  cycleEmitter(): void;
  press(action: SpaceAction, held: boolean): void;
  dispose(): void;
}
export interface SpaceOptions {
  /** @deprecated Old caller option. Classic bindings are always active. */
  readonly scheme?: FlightScheme;
  readonly request: SpaceRequest;
  readonly signal: AbortSignal;
  onStatus(message: string): void;
  onObservePause?(paused: boolean): void;
  onFrame(data: {
    /** Present only after a ship passed a real hangar mouth and landed. */
    aboard?: boolean;
    speed: number;
    drive: Readonly<DriveReadout>;
    health: number;
    camera: string;
    paused: boolean;
    fps: number;
    sight?: { x: number; y: number };
    emitter: { label: string; tint: string; count: number };
    targetName?: string;
    targetHealth?: number;
  }): void;
}

/** @param canvas - The sole active flight viewport.
 * @param options - One launch; neither credentials nor World state.
 * @returns Controls only after shaders and a real first frame are ready. */
export async function startSpace(
  canvas: HTMLCanvasElement,
  options: SpaceOptions,
): Promise<SpaceHandle> {
  options.signal.throwIfAborted();
  options.onStatus(options.request.battle?.observe ? "Assembling both fleets…" : "Assembling spacecraft and crew…");
  const result = await assembleOnce<Response>(
    () => new Worker(new URL("./fleet.worker.ts", import.meta.url), { type: "module" }),
    options.request,
    options.signal,
    "spacecraft",
  );
  options.signal.throwIfAborted();
  if ("error" in result) throw Error(result.error);
  options.onStatus("Preparing the orbital view…");
  return fly(canvas, options, result.fleet);
}
