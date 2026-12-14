import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { IndexedContact } from "./native-contact-chamber";

interface HallAnchor {
  readonly frame: DurableId;
  readonly westMm: number;
  readonly floorMm: number;
  readonly centerZmm: number;
}
export const capOwner = parseDurableId("review:injected-stairwell-cap", "");

/** Construct an intentionally illegal thin solid that seals the entire stairwell at the upper slab.
 * @param anchor - Actual cold placement. No angle, centreline or ramp from the route verifier is used.
 * @returns Closed indexed box in frame metres. This mesh is used ONLY by the negative control;
 * the positive oracle never substitutes hand-authored boxes for production contact. */
export function obstructedOpening(anchor: HallAnchor): IndexedContact {
  const x = anchor.westMm / 1000,
    y = anchor.floorMm / 1000,
    z = anchor.centerZmm / 1000;
  const vertices = [
    [2.5, 2.875, -4.375],
    [9.125, 2.875, -4.375],
    [9.125, 2.875, -2.625],
    [2.5, 2.875, -2.625],
    [2.5, 3, -4.375],
    [9.125, 3, -4.375],
    [9.125, 3, -2.625],
    [2.5, 3, -2.625],
  ] as const;
  return {
    positions: Float32Array.from(vertices.flatMap(([dx, dy, dz]) => [x + dx, y + dy, z + dz])),
    indices: Uint16Array.from([
      0, 1, 2, 0, 2, 3, 4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3,
      7, 4, 3, 4, 0,
    ]),
  };
}
