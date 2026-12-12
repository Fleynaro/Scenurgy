import { noise } from "./stream";

/** A node is an interval of dry outlets swept through successive axial
 * stations. Splitting an interval conserves all outlets and leaves one
 * shared vertical edge at the fork. Identifiers describe ancestry, never
 * tessellation or traversal order. */
export interface Branch {
  readonly path: string;
  readonly start: number;
  readonly stop: number;
  readonly low: number;
  readonly high: number;
  readonly children?: readonly [Branch, Branch];
}

/** Conservative in-plane envelope. All renderers must resolve the same
 * outlets, daughter splits and terminal stations before choosing an LOD. */
export interface KarstPlan {
  readonly root: Branch;
  readonly neck: number;
  readonly lanes: number;
  readonly pitch: number;
  readonly advance: number;
  readonly decline: number;
}

/** @param half - Transverse dry half-span measured between the pad's outer stations.
 * @param run - Underground half-span from the portal to the last dry row.
 * @param seed - Independent, installed owner stream.
 * @returns A binary distributary tree and disjoint terminal reservations.
 * The anatomical constraints are metres, not a number of painted cells.
 * The fixed work ceiling bounds five outlets and consequently nine owned
 * branches. Neither a stock name nor a World seed selects a graph. */
export function planKarst(half: number, run: number, seed: number): KarstPlan {
  if (
    !Number.isFinite(half) ||
    !Number.isFinite(run) ||
    !Number.isSafeInteger(seed) ||
    half < 9 ||
    run < 14 ||
    half > 240 ||
    run > 240
  )
    throw Error("Insufficient dry section");
  // Keep at least a metre of rock above the galleries by descending in the
  // common shaft first. Leave a full 22% outer margin along either dry side.
  const width = 1.56 * half;
  const neck = run * 0.16;
  const available = run - neck - 0.65;
  // A fork with both future split planes and rounded shoulders needs an
  // independent 3.2m transverse lane and at least 2.2m of axial budget.
  const capacity = Math.min(5, Math.floor(width / 3.2), Math.floor(available / 2.2));
  if (capacity < 2) throw Error("No independent passage");
  const lanes = 2 + Math.floor(noise(seed, 0, 233) * (capacity - 1));
  const pitch = width / lanes;
  const advance = available / 13;
  const decline = (0.08 + 0.27 * noise(seed, 0, 237)) / 13;
  // The first row spreads out from the rough entry ring. Keep the next row
  // open across the entire width for a real turning path. At least two more
  // intervals separate the deepest possible split (10) from a terminal cap.
  function branch(low: number, high: number, start: number, key: number, path: string): Branch {
    const count = high - low;
    const stop =
      count === 1
        ? 12 + Math.floor(noise(seed, key, 246) * 2)
        : start + (key === 1 ? 3 : 1) + Math.floor(noise(seed, key, 247) * 2);
    const node = { low, high, start, stop, path };
    if (count === 1) return node;
    const mid = low + 1 + Math.floor(noise(seed, key, 248) * (count - 1));
    return {
      ...node,
      children: [
        branch(low, mid, stop, 2 * key, path + "a"),
        branch(mid, high, stop, 2 * key + 1, path + "b"),
      ],
    };
  }
  return { root: branch(0, lanes, 0, 1, "r"), lanes, pitch, neck, advance, decline };
}
