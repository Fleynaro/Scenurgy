import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { withNativeContacts } from "../physics/native-contact-chamber";
import type { ContactQueries, IndexedContact } from "../physics/native-contact-chamber";

export interface NativeHallScene {
  /** Origin of the west door's finished threshold in its measured frame, millimetres. */
  readonly anchor: {
    readonly frame: DurableId;
    readonly westMm: number;
    readonly floorMm: number;
    readonly centerZmm: number;
  };
  /** Independently bound body owners, taken from the committed generation receipt. */
  readonly ids: { readonly hall: DurableId; readonly stair: DurableId; readonly apron: DurableId };
  /** The three actual independently rebuilt contact layers from the cold journal. */
  readonly shell: IndexedContact;
  readonly stair: IndexedContact;
  readonly apron: IndexedContact;
}

/** Query coordinates are in metres relative to the hall anchor, but calls measure in actual world space. */
export interface HallQueries extends ContactQueries {
  /** Inverse of the fixture placement for comparing the reported world-space support. */
  readonly floorM: number;
}

/** Actor collision envelope including clearance margin; never imported from the production route
 * solver. A separate regression can now change an allowed step without resizing the body shape. */
export const nativeHallWalker = { radiusM: 0.35, heightM: 1.8, maxStepM: 0.2 } as const;

export const capOwner = parseDurableId("review:injected-stairwell-cap", "");

/** Construct an intentionally illegal thin solid that seals the entire stairwell at the upper slab.
 * @param anchor - Actual cold placement. No angle, centreline or ramp from the route verifier is used.
 * @returns Closed indexed box in frame metres. This mesh is used ONLY by the negative control;
 * the positive oracle never substitutes hand-authored boxes for production contact. */
export function obstructedOpening(anchor: NativeHallScene["anchor"]): IndexedContact {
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

/** Exercise the repository's pinned Havok WASM as a separate oracle. NullEngine removes only the
 * graphics dependency. PhysicsShapeMesh is essential here: using a convex hull across the shell
 * or a sloped proxy for the steps would answer a different question.
 * @param input - Accepted and restored indexed meshes, pose and receipt owners.
 * @param capped - Add the known independent obstruction only for a deliberate negative control.
 * @param check - Synchronous visitor while the native world and all its bodies remain alive.
 * @returns The visitor's result; native bodies/shapes and scene are always released after it. */
export async function inNativeHall<T>(
  input: NativeHallScene,
  capped: boolean,
  check: (q: HallQueries) => T,
): Promise<T> {
  const { westMm, floorMm, centerZmm, frame } = input.anchor;
  const place = ([x, y, z]: Vec3): Vec3 => [
    westMm / 1000 + x,
    floorMm / 1000 + y,
    centerZmm / 1000 + z,
  ];
  const bodies = [
    { owner: input.ids.apron, contact: input.apron },
    { owner: input.ids.hall, contact: input.shell },
    { owner: input.ids.stair, contact: input.stair },
  ];
  if (capped) bodies.push({ owner: capOwner, contact: obstructedOpening(input.anchor) });
  return withNativeContacts(
    {
      frame,
      covered: { min: place([-4, -2, -9]), max: place([18, 12, 9]) },
      bodies,
      profile: {
        radius: nativeHallWalker.radiusM,
        height: nativeHallWalker.heightM,
        maxDistance: 9,
        endpointError: 1e-5,
      },
    },
    (q) =>
      check({
        floorM: floorMm / 1000,
        ray: (a, b) => q.ray(place(a), place(b)),
        sweep: (a, b) => q.sweep(place(a), place(b)),
      }),
  );
}
