import { freezeData, parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { HallShellRequest } from "@scenurgy/settlement-pack";

/** A real exterior landing, not an assertion of continuous terrain outside the reference hall.
 * The quantized slab under the entry owns its outside support; interior support is the hall floor. */
export const hallApronProfile = freezeData({
  version: "settlement:reference-hall-apron/v1",
  minXmm: -2000,
  maxXmm: 0,
  halfWidthMm: 1500,
  thicknessMm: 125,
} as const);

const id = parseLocalId("apron", "/hall/apron");
const slot = parseLocalId("stone", "/hall/apron/slot");
const faces = [
  { corners: [0, 1, 2, 3], normal: [0, 1, 0] },
  { corners: [7, 6, 5, 4], normal: [0, -1, 0] },
  { corners: [0, 4, 5, 1], normal: [-1, 0, 0] },
  { corners: [1, 5, 6, 2], normal: [0, 0, 1] },
  { corners: [2, 6, 7, 3], normal: [1, 0, 0] },
  { corners: [3, 7, 4, 0], normal: [0, 0, -1] },
] as const;

/** An Indexed Babylon materialization and a welded native static shape share the same corners.
 * @param at - West door centre and finished floor in frame-local integer millimetres.
 * @returns A closed solid whose upper face ends exactly on the west doorway plane. */
export function buildHallApron(at: HallShellRequest) {
  const p = hallApronProfile,
    x0 = (at.westMm + p.minXmm) / 1000,
    x1 = (at.westMm + p.maxXmm) / 1000,
    z0 = (at.centerZmm - p.halfWidthMm) / 1000,
    z1 = (at.centerZmm + p.halfWidthMm) / 1000,
    y0 = at.floorMm / 1000,
    y1 = (at.floorMm - p.thicknessMm) / 1000;
  const points = [
    [x0, y0, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y0, z0],
    [x0, y1, z0],
    [x0, y1, z1],
    [x1, y1, z1],
    [x1, y1, z0],
  ] as const;
  // Hard edge normals require split vertices visually. Use the original shared indices for
  // collision so its solid is welded rather than adjoining disconnected, zero-thickness quads.
  const geometry: GeometryBatch = {
    id,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
    positions: new Float32Array(faces.flatMap((f) => f.corners.flatMap((i) => points[i]))),
    normals: new Float32Array(faces.flatMap((f) => f.corners.flatMap(() => f.normal))),
    indices: new Uint16Array(
      faces.flatMap((_, i) => {
        const n = i * 4;
        return [n, n + 1, n + 2, n, n + 2, n + 3];
      }),
    ),
    surfaces: [{ slot, firstIndex: 0, indexCount: 36 }],
  };
  const collision = {
    positions: new Float32Array(points.flat()),
    indices: new Uint16Array(faces.flatMap(({ corners: [a, b, c, d] }) => [a, b, c, a, c, d])),
    solids: [{ id, firstIndex: 0, indexCount: 36 }],
  };
  return {
    frame: at.frame,
    geometry,
    collision,
    parts: [{ id, slot, firstIndex: 0, indexCount: 36 }],
  };
}
