import { VectorGateway } from "../generation/gateway";
import { DrivePhysics, type DriveImpact } from "./drive/physics";
import { ResidentGround } from "./drive/ground";
import { assemble } from "./drive/assembly";
import { createDriveStage } from "./drive/stage";
import { sliced } from "./drive/stream";
import { drive } from "./drive/session";
import type { Action } from "./drive/controls";
import { savedDrawDistance, type DriveGraphicsControls } from "./drive/graphics";
import type { DriveRequest } from "./launch";
import { cityGarage } from "./city/garage";
import { citySpawn } from "./city/walk";
import type { CityMode } from "./city/runtime";

export interface DriveOptions extends DriveRequest {
  readonly signal: AbortSignal;
  readonly city?: boolean;
  readonly onStatus: (message: string) => void;
  readonly onFrame: (info: {
    speedKmh: number;
    camera: string;
    paused: boolean;
    mode?: CityMode;
    prompt?: string;
  }) => void;
}
export interface DriveHandle extends DriveGraphicsControls {
  pause(paused: boolean): void;
  reset(): void;
  cycleCamera(): void;
  press(input: Action, held: boolean): void;
  interact?(): void;
  /** Pedestrian equipment only. */
  toggleRpg?(): void;
  /** Fire along the displayed sight when ready. */
  fireRpg?(): void;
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
  // Additional distance is visual only; the existing 3 × 3 contact ring remains authoritative.
  let request = { ...options.world, radius: 1 as const, focusDetail: true, horizon: savedDrawDistance() };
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
      "cityMode",
      "cityFooting",
      "parkedCars",
      "cityCar",
      "boardingDoor",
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
      "worldHorizon",
      "worldHour",
      "horizonCells",
      "lightingTone",
      "shadowSize",
      "skyDarkness",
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
  async function firstWindow() {
    try {
      return await gateway.generate(request, notify);
    } catch (cause) {
      if (signal.aborted || !request.horizon || !(cause instanceof RangeError) ||
        cause.message !== "Survey exceeds the resident budget. Select a shorter horizon.") throw cause;
      notify("This map needs a shorter horizon. Loading the playable area…");
      request = { ...request, horizon: 0 };
      return gateway.generate(request, notify);
    }
  }
  try {
    const [vehicle, frame] = await Promise.all([
      assemble({ ...options, boarding: options.city === true }, signal),
      firstWindow(),
    ]);
    signal.throwIfAborted();
    // Keep the existing pool warm only when this window can submit an
    // interactive cut. Recreating the complete planner on first hit stalls
    // damage feedback even though the simulation continues to advance.
    if (options.city && !frame.instances.some(item => item.params?.interior === true))
      gateway.releaseIdleWorkers();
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
    const stock = options.city ? cityGarage(vehicle) : [vehicle];
    const street = options.city
      ? citySpawn(
          ground,
          spawn,
          stock.map((entry) => entry.rig),
        )
      : undefined;
    if (options.city && !street) throw Error("No safe parking group near the starting point.");
    const positions = street?.cars ?? [spawn];
    notify("Preparing suspension and contact surfaces…");
    const events: { deliver: (hit: DriveImpact) => void } = { deliver: () => undefined };
    const fleet = [];
    for (let i = 0; i < positions.length; i++) {
      const parked = positions[i]!;
      const entry = stock[i]!;
      const physics = await DrivePhysics.create(entry.rig, parked, (hit) => events.deliver(hit));
      if (signal.aborted) {
        physics.dispose();
        signal.throwIfAborted();
      }
      cleanup.push(() => physics.dispose());
      fleet.push({ vehicle: entry, physics, spawn: parked });
    }
    notify("Preparing the driving view…");
    const { runtime, initial } = await createDriveStage(
      canvas,
      frame,
      signal,
      options.city ? { materials: "standard", startingScaleTier: 2 } : {},
    );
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
        fleet,
        ...(street && { walker: street.walker }),
        gateway,
        runtime,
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
