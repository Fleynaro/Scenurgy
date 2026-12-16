import type { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { bindMechanisms } from "../../gallery/interactions/partition";
import type { sampling } from "../../gallery/rendering/quality";
import { sliced } from "../drive/stream";
import type { SpaceRequest } from "../space-launch";
import { assembleOnce } from "../worker-assembly";
import type { Appearance, DetailRequest, Fleet } from "./fleet";
import type { DetailResponse } from "./fleet.worker";
import { pilotSlot } from "./battle";
import { contactLod, type FlightLod } from "./flight-lod";
import { mountHull, type FlightMount } from "./mount";
import type { SpacePose, Vec3 } from "./physics";

type Drives = Pick<Appearance, "engines" | "exhausts">;

/** Each slot belongs to an occurrence; duplicate hulls never share damage or lamps. */
interface Slot {
  readonly index: number;
  readonly radius: number;
  shown: FlightLod;
  wanted: FlightLod;
  job?: AbortController;
  applyingCut: boolean;
  /** The last intact drawing for instant Reset. Never submit a pristine LOD over a cut. */
  intact?: { mount: FlightMount; lod: FlightLod };
  retryAt: number;
}

export interface FlightDetails {
  /** Sample the effective eye once per presented frame, in player-relative space. */
  frame(samples: readonly SpacePose[], origin: Vec3, camera: { position: Vec3; fov: number }): void;
  /** Stable, presented LODs for telemetry; never optimistic worker requests. */
  labels(): string;
  /** @param index - Contact occurrence. @param meshes - Edited provider streams. @param lod - Actual sampled drawing.
   * @returns True only when published; false for a stale or terminal revision. */
  replace(index: number, meshes: readonly GalleryMesh[], lod?: FlightLod, drives?: Drives): Promise<boolean>;
  reset(): void;
  dispose(): void;
}

/** @param request - Render-only settings. @param signal - Outlives neither a visit
 * nor a change of band. @returns Transferred draw data, no live builder state. */
async function prepare(request: DetailRequest, signal: AbortSignal): Promise<Appearance> {
  const result = await assembleOnce<DetailResponse>(
    () => new Worker(new URL("./fleet.worker.ts", import.meta.url), { type: "module" }),
    request,
    signal,
    "contact detail",
  );
  if ("error" in result) throw Error(result.error);
  return result.visual;
}

/** @param scene - The current flight scene. @param quality - Material sampling only.
 * @param request - Same scalar selections as the initial assembly.
 * @param fleet - Immutable authority for pivots, physical bounds and contacts.
 * @param mounts - Mutable presentation slots shared with the session's draw loop.
 * @param signal - Abort on leaving flight. @param build - Asynchronous drawing provider.
 * @param power - Current occurrence spool for atomic LOD handoffs, if mounted.
 * @returns A one-job LOD scheduler. No camera-driven changes to game state. */
export function flightDetails(
  scene: Scene,
  quality: ReturnType<typeof sampling>,
  request: SpaceRequest,
  fleet: Fleet,
  mounts: FlightMount[],
  signal: AbortSignal,
  build = prepare,
  power: (index: number) => number = () => 0,
): FlightDetails {
  const occupied = pilotSlot(fleet.battle);
  const slots: Slot[] = fleet.ships.map((ship, index) => {
    const shown = ship.lod ?? (index === occupied ? "near" : "far");
    return {
      index,
      radius: Math.hypot(...ship.half),
      shown,
      wanted: shown,
      applyingCut: false,
      retryAt: 0,
    };
  });
  let samples: readonly SpacePose[] = [],
    origin: Vec3 | undefined;
  let loading = false,
    closed = false;

  /** @param slot - Exactly one contact. @param lod - Requested band.
   * @param scar - A damaged drawing owns its topology until reset. Rebuilding
   * uncut Far after damage would resurrect destroyed parts.
   * @returns Whether an entire new drawing replaced the former drawing.
   */
  async function install(slot: Slot, lod: FlightLod,
    scar?: { readonly meshes: readonly GalleryMesh[]; readonly drives: Drives }) {
    const { index } = slot;
    const ship = fleet.ships[index],
      selection = index === 0 ? request.pilot : request.contacts[index - 1];
    if (closed || !ship || !selection || samples[index]?.disabled) return false;
    slot.job?.abort();
    const job = new AbortController();
    slot.job = job;
    slot.applyingCut = !!scar;
    let pending: FlightMount | undefined;
    try {
      const visual: Appearance = scar
        ? { ...scar.drives, meshes: scar.drives.engines.length
              ? bindMechanisms({ meshes: scar.meshes, emissionControls: scar.drives.engines }).meshes
              : scar.meshes }
        : await build({ selection, lod, quality: request.quality }, job.signal);
      job.signal.throwIfAborted();
      if (!visual.meshes.length) return false;
      // Slicing keeps uploads off the simulation tick. The candidate is hidden
      // through every yield; retain the old drawing until all meshes arrive.
      pending = await sliced(
        mountHull(scene, quality, { ...ship, ...visual, lod }, index, undefined, false),
        job.signal,
      );
      const pose = samples[index],
        old = mounts[index];
      if (job.signal.aborted || !origin || !pose || pose.disabled || !old) return false;
      pending.frame(pose, origin, power(index), 0);
      if (scar && !slot.intact) {
        old.hide();
        slot.intact = { mount: old, lod: slot.shown };
      } else old.dispose();
      mounts[index] = pending;
      pending = undefined;
      slot.shown = lod;
      return true;
    } catch (error) {
      if (job.signal.aborted) return false;
      if (scar) throw error;
      // A transient build failure must neither blank the ship nor launch a
      // failing worker every render tick. Keep the working representation.
      slot.retryAt = performance.now() + 5000;
      return false;
    } finally {
      pending?.dispose();
      if (slot.job === job) {
        slot.applyingCut = false;
        delete slot.job;
      }
    }
  }

  /** Abort both types of candidate. The session always owns active drawings. */
  function reset() {
    for (const slot of slots) {
      slot.job?.abort();
      slot.retryAt = 0;
      if (slot.intact) {
        mounts[slot.index]?.dispose();
        mounts[slot.index] = slot.intact.mount;
        slot.shown = slot.intact.lod;
        delete slot.intact;
      }
    }
  }
  function dispose() {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", dispose);
    reset();
  }
  signal.addEventListener("abort", dispose, { once: true });
  return {
    reset,
    dispose,
    labels: () => slots.map((s) => s.shown).join(","),
    replace(index, meshes, lod = "near", drives = { engines: [] }) {
      const slot = slots[index];
      return index !== occupied && slot && meshes.length
        ? install(slot, lod, { meshes, drives })
        : Promise.resolve(false);
    },
    frame(poses, base, camera) {
      if (closed) return;
      samples = poses;
      origin = base;
      let next: Slot | undefined;
      for (const slot of slots) {
        const pose = samples[slot.index];
        if (slot.index === occupied || !pose) continue;
        if (fleet.battle?.observe && fleet.ships[slot.index]?.station) continue;
        if (pose.disabled) {
          slot.job?.abort();
          continue;
        }
        if (slot.applyingCut || slot.intact) continue;
        const p = pose.position,
          eye = camera.position;
        const distance = Math.hypot(
          p.x - base.x - eye.x,
          p.y - base.y - eye.y,
          p.z - base.z - eye.z,
        );
        const wanted = contactLod(slot.radius, distance, camera.fov, slot.shown);
        if (wanted !== slot.wanted) slot.job?.abort();
        slot.wanted = wanted;
        if (loading || wanted === slot.shown || performance.now() < slot.retryAt) continue;
        // Prioritize a close approach over retiring another distant drawing.
        if (!next || wanted === "near") next = slot;
      }
      if (next) {
        loading = true;
        void install(next, next.wanted).finally(() => {
          loading = false;
        });
      }
    },
  };
}
