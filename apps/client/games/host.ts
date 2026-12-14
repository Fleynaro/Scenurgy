import { VectorGateway } from "../generation/gateway";
import { DrivePhysics, type DriveImpact } from "./drive/physics";
import { ResidentGround } from "./drive/ground";
import { assemble } from "./drive/assembly";
import { createDriveStage } from "./drive/stage";
import { sliced } from "./drive/stream";
import { drive } from "./drive/session";
import type { Action } from "./drive/controls";
import type { DriveGraphicsControls } from "./drive/graphics";
import type { DriveRequest } from "./launch";

export interface DriveOptions extends DriveRequest {
  readonly signal: AbortSignal;
  readonly onStatus: (message: string) => void;
  readonly onFrame: (info: { speedKmh: number; camera: string; paused: boolean }) => void;
}
export interface DriveHandle extends DriveGraphicsControls {
  pause(paused: boolean): void;
  reset(): void;
  cycleCamera(): void;
  press(input: Action, held: boolean): void;
  dispose(): void;
}

/** @param canvas - Garage-owned viewport. @param options - Checked launch
 * packet and bounded HUD sinks. @returns A disposable, nonpersistent session
 * once its first real frame is ready. Closing setup can abort every phase.
 * A footprint straddles a seam before its centre reaches it, so driving
 * always requests a foreground ring, even for single-page editor shots. */
export async function startDrive(
  canvas: HTMLCanvasElement,
  options: DriveOptions,
): Promise<DriveHandle> {
  const { signal: external, onStatus } = options;
  external.throwIfAborted();
  if (options.world.map.mode !== "exterior") throw Error("Choose an exterior world for driving.");
  const request = { ...options.world, radius: 1 as const, focusDetail: true };
  const gateway = new VectorGateway();
  const ground = new ResidentGround();
  const lifetime = new AbortController(),
    { signal } = lifetime;
  const cleanup: (() => void)[] = [
    () => {
      gateway.dispose();
    },
    () => {
      ground.dispose();
    },
  ];
  function dispose() {
    if (signal.aborted) return;
    external.removeEventListener("abort", dispose);
    lifetime.abort();
    for (const release of cleanup.reverse()) release();
    cleanup.length = 0;
    for (const key of [
      "ready",
      "vehicleModel",
      "occupants",
      "page",
      "instances",
      "retained",
      "generationMs",
      "uploadPeakMs",
      "speedKmh",
      "position",
      "heading",
      "camera",
      "view",
      "fps",
      "draws",
      "triangles",
      "pixelScale",
      "worldLod",
      "materialTier",
      "resolutionMode",
      "driveMs",
      "frameMs",
      "impacts",
      "vehicleDamage",
      "driveLoss",
      "wheelDamage",
      "steeringPull",
      "lastHit",
      "damageHits",
      "paintDamage",
      "brokenLamps",
      "detachedBumpers",
      "fallen",
      "follow",
      "droppedSeconds",
    ])
      Reflect.deleteProperty(canvas.dataset, key);
  }
  external.addEventListener("abort", dispose, { once: true });
  function notify(message: string) {
    if (!signal.aborted) onStatus(message);
  }
  try {
    const [vehicle, frame] = await Promise.all([
      assemble(options, signal),
      gateway.generate(request, notify),
    ]);
    signal.throwIfAborted();
    canvas.dataset.vehicleModel = options.model ?? "vehicles/modern-car";
    canvas.dataset.occupants = String(vehicle.crew.length);
    notify("Finding a clear starting point…");
    await sliced(ground.prepare(frame), signal);
    signal.throwIfAborted();
    ground.commit(frame);
    const { halfWidth, halfLength } = vehicle.rig;
    const spawn = ground.spawn(halfWidth, halfLength, undefined, vehicle.rig.height);
    if (!spawn)
      throw Error(
        "No clear, dry starting point for this vehicle. Move the page or choose another world.",
      );
    notify("Preparing suspension and contact surfaces…");
    const events: { deliver: (hit: DriveImpact) => void } = { deliver: () => undefined };
    const physics = await DrivePhysics.create(vehicle.rig, spawn, (hit) => {
      events.deliver(hit);
    });
    // A native WASM initialization cannot be preempted. Discard a late
    // backend before allocating the canvas, never into the next visit.
    if (signal.aborted) {
      physics.dispose();
      signal.throwIfAborted();
    }
    cleanup.push(() => {
      physics.dispose();
    });
    notify("Preparing the driving view…");
    const { runtime, initial } = await createDriveStage(canvas, frame, signal);
    if (signal.aborted) {
      runtime.dispose();
      signal.throwIfAborted();
    }
    cleanup.push(() => {
      runtime.dispose();
    });
    return await drive(
      {
        canvas,
        signal,
        ground,
        physics,
        gateway,
        runtime,
        vehicle,
        request,
        events,
        dispose,
        notify,
        onFrame: options.onFrame,
        own: (release) => cleanup.push(release),
      },
      initial,
    );
  } catch (e) {
    dispose();
    throw e;
  }
}
