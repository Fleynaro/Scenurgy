import type { Scene } from "@babylonjs/core/scene";
import type { FaceGrid } from "../../rendering/static-surfaces/lattice";
import type { SheetTier } from "../sheet-residency";
import { installTerraceDetail } from "./terrace-detail";

/** @param grid - Sealed local survey in millimetres, not a guessed owner centre.
 * @param eye - Active camera, in the same frame in metres.
 * @param active - Current display resolution.
 * @returns A hysteresis choice for this display only. Compare against the
 * nearest point on the whole solid's envelope, not the middle of a long
 * tunnel. Four cells for detail and seven for reduction leave three cells
 * of slack when the observer pauses or changes direction at the boundary. */
export function terraceTier(
  grid: FaceGrid,
  eye: { readonly x: number; readonly y: number; readonly z: number },
  active: SheetTier,
): SheetTier {
  const { originMm, size, cellMm } = grid;
  const x = (1000 * eye.x - originMm[0]) / cellMm,
    y = (1000 * eye.y - originMm[1]) / cellMm,
    z = (1000 * eye.z - originMm[2]) / cellMm;
  const dx = Math.max(0, -x, x - size[0]),
    dy = Math.max(0, -y, y - size[1]),
    dz = Math.max(0, -z, z - size[2]);
  const d = dx * dx + dy * dy + dz * dz;
  if (!Number.isFinite(d)) return active;
  return d <= 16 ? "cells" : d >= 49 ? "patches" : active;
}

type Inputs = Parameters<typeof installTerraceDetail>;

/** @param source - Bound scene, current World and owner lifetime.
 * @param report - Report the actual attached sheet only after rendering
 * it. The signed source count, static contacts and SDK profile stay intact.
 * The initial frame does not wait for this optional optimisation. Disabled
 * stock or a rejected handoff leaves the original presentation available. */
export async function followTerrace(
  source: Inputs,
  report: (tier: SheetTier, original: number, resident: number) => void,
): Promise<void> {
  const [, district, scene, signal] = source;
  const live = () => !signal.aborted && !scene.isDisposed;
  if (!live()) return;
  const sheet = await installTerraceDetail(...source);
  if (!sheet) return;
  const grid = district.parts.find((p) => p.offer.owner === sheet.owner)?.physical.run?.cut?.field;
  const initial = sheet.read();
  if (!grid || !initial || !live()) {
    sheet.dispose();
    return;
  }
  watch(scene, signal, grid, sheet, (tier, count) => {
    report(tier, initial.triangles, count);
  });
}

type Sheet = NonNullable<Awaited<ReturnType<typeof installTerraceDetail>>>;

/** Reconsider a refused preparation only after the camera crosses back.
 * Never allocate per-frame demand records or retry a failed upload in a loop. */
function watch(
  scene: Scene,
  signal: AbortSignal,
  grid: FaceGrid,
  sheet: Sheet,
  publish: (tier: SheetTier, triangles: number) => void,
) {
  let active: SheetTier = "cells",
    pending = false,
    dirty = true,
    refused = false,
    closed = false;
  const tick = () => {
    if (closed || signal.aborted) return;
    if (!sheet.current()) {
      dispose();
      return;
    }
    if (dirty) {
      const state = sheet.read();
      if (!state) return;
      publish(state.tier, state.triangles);
      dirty = false;
    }
    const camera = scene.activeCamera;
    if (pending || !camera) return;
    const desired = terraceTier(grid, camera.globalPosition, active);
    if (desired === active) {
      refused = false;
      return;
    }
    if (refused) return;
    pending = true;
    const wanted = () =>
      !closed &&
      !signal.aborted &&
      scene.activeCamera === camera &&
      terraceTier(grid, camera.globalPosition, active) === desired;
    // Preparation may finish after an orbit switch, shutdown or save.
    // The sheet receiver repeats this demand check AT publication.
    const finish = (ok: boolean) => {
      pending = false;
      if (closed) return;
      if (ok) {
        active = desired;
        dirty = true;
      } else refused = wanted();
    };
    void sheet.select(desired, wanted).then(finish, () => {
      finish(false);
    });
  };
  const observer = scene.onAfterRenderObservable.add(tick);
  function dispose() {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", dispose);
    scene.onAfterRenderObservable.remove(observer);
    sheet.dispose();
  }
  signal.addEventListener("abort", dispose, { once: true });
}
