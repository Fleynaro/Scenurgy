import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import type {
  SubtractiveVolume,
  TerrainPortal,
  VolumeSurface,
  VoxelBox,
} from "@scenurgy/nature-pack";

export const frame = parseDurableId("tests:rock-volume", "");
export const rock = parseDurableId("tests:solid-ground", ""),
  builder = new SubtractiveVolumeBuilder();

/** @param axis - Longitudinal grid basis. @param direction - Which side of the cliff is outdoors.
 * @returns A translated rock ledge: outdoor datum 0 m; a three-metre-high hollow is cut from the
 * adjoining six-metre-high earth. The march route is a request, not a connectivity declaration. */
export function fixture(axis: "x" | "z" = "x", direction: 1 | -1 = 1) {
  const gate = direction === 1 ? 5 : 7,
    first = direction === 1 ? gate : gate - 5,
    last = direction === 1 ? gate + 5 : gate;
  const point = (along: number, y: number, across: number): Vec3 =>
    axis === "x" ? [along, y, across] : [across, y, along];
  const cut: VoxelBox = { min: point(first, 2, 4), max: point(last, 5, 7) };
  const q: SubtractiveVolume = {
    frame,
    sourcePin: "a".repeat(64),
    originMm: [-3000, -2000, 5000],
    cellMm: 1000,
    size: [12, 9, 12],
    columns: Array.from({ length: 144 }, (_, i) => {
      const along = axis === "x" ? i % 12 : Math.floor(i / 12);
      return (direction === 1 ? along < gate : along >= gate) ? 2 : 8;
    }),
    voids: [cut],
    protected: [],
    protectedComplete: true,
  };
  const p: TerrainPortal = {
    axis,
    direction,
    gate,
    outsideCells: 3,
    insideCells: 4,
    acrossMin: 4,
    widthCells: 3,
    floor: 2,
    headroomCells: 3,
  };
  return { q, p, cut };
}
/** @param q - One fully declared grant. @returns Actual transient buffers even for a sealed design:
 * successful materialization is intentionally weaker than a positive portal witness. */
export function build(q: SubtractiveVolume): VolumeSurface {
  const r = builder.build(q);
  if (r.kind !== "Built") throw Error("Fixture failed to build: " + JSON.stringify(r));
  return r.mesh;
}
