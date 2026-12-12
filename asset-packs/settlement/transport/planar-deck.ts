import { parseLocalId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";

export const planarRoadDeckVersion = "settlement:planar-road-deck/v1";

export interface PlanarRoadDeckRequest {
  readonly frame: DurableId;
  readonly fromMm: Vec3;
  readonly toMm: Vec3;
  readonly widthMm: number;
  readonly thicknessMm: number;
}
export interface PlanarRoadDeck {
  readonly frame: DurableId;
  readonly version: typeof planarRoadDeckVersion;
  readonly geometry: GeometryBatch & RouteMesh;
  readonly collision: RouteMesh;
}

const roadDeck = parseLocalId("road-deck", "");
const top = parseLocalId("pavement", "");
const sides = parseLocalId("road-structure", "");
const faces = [
  [0, 1, 2, 3],
  [4, 7, 6, 5],
  [0, 4, 5, 1],
  [1, 5, 6, 2],
  [2, 6, 7, 3],
  [3, 7, 4, 0],
] as const;

/** Frame-local values use the pack's exact 125 mm construction lattice. The size bound
 * keeps Float32 positions lossless and exact native indexed readback practical. */
const quantumMm = 125;
const maxFrameMm = 64000;
const aligned = (n: number) =>
  Number.isSafeInteger(n) && n % quantumMm === 0 && Math.abs(n) <= maxFrameMm;

function normal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const,
    ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
  const n: Vec3 = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  const length = Math.hypot(...n);
  return [n[0] / length, n[1] / length, n[2] / length];
}

/** Build a closed, constant cross-section level deck or grade. Top and underside use the
 * same longitudinal pitch. This provider never treats a mesh's existence as feasibility
 * and does not infer land bearings, ownership, a junction, or a valid World action. */
export function buildPlanarRoadDeck(request: PlanarRoadDeckRequest): PlanarRoadDeck {
  const { fromMm: a, toMm: b, widthMm, thicknessMm } = request;
  const alongX = a[2] === b[2] && a[0] !== b[0];
  const alongZ = a[0] === b[0] && a[2] !== b[2];
  const axis = alongX ? 0 : 2;
  const run = b[axis] - a[axis];
  const xSign = run > 0 ? 1 : -1;
  const length = Math.abs(run);
  const rise = b[1] - a[1];
  const half = widthMm / 2;
  if (
    !request.frame ||
    (!alongX && !alongZ) ||
    ![...a, ...b, half, thicknessMm].every(aligned) ||
    widthMm <= 0 ||
    widthMm > 16000 ||
    thicknessMm <= 0 ||
    thicknessMm > 4000 ||
    length > 100000 ||
    Math.abs(rise) > length
  )
    throw RangeError("Unsupported planar road deck");

  // The transverse axis rotates along with the longitudinal one. This preserves the
  // winding for negative directions instead of mirroring one world axis.
  const vertex = (x: number, y: number, z: number): Vec3 => {
    const mm: Vec3 = alongX
      ? [a[0] + xSign * x, a[1] + y, a[2] + xSign * z]
      : [a[0] - xSign * z, a[1] + y, a[2] + xSign * x];
    if (!mm.every(aligned)) throw RangeError("Deck exceeds frame lattice");
    return [mm[0] / 1000, mm[1] / 1000, mm[2] / 1000];
  };
  const corners = [
    vertex(0, 0, -half),
    vertex(0, 0, half),
    vertex(length, rise, half),
    vertex(length, rise, -half),
    vertex(0, -thicknessMm, -half),
    vertex(0, -thicknessMm, half),
    vertex(length, rise - thicknessMm, half),
    vertex(length, rise - thicknessMm, -half),
  ] as const;
  const positions = new Float32Array(72);
  const normals = new Float32Array(72);
  const renderIndices = new Uint16Array(36);
  const contactIndices = new Uint16Array(36);
  for (const [i, [p, q, r, s]] of faces.entries()) {
    const points = [corners[p], corners[q], corners[r], corners[s]] as const;
    const n = normal(points[0], points[1], points[2]);
    for (let j = 0; j < points.length; j++) {
      const at = 3 * (4 * i + j);
      const point = points[j];
      if (!point) throw Error("Incomplete road deck");
      positions.set(point, at);
      normals.set(n, at);
    }
    const base = 4 * i;
    renderIndices.set([base, base + 1, base + 2, base, base + 2, base + 3], 6 * i);
    contactIndices.set([p, q, s, q, r, s], 6 * i);
  }
  return {
    frame: request.frame,
    version: planarRoadDeckVersion,
    geometry: {
      id: roadDeck,
      positions,
      normals,
      indices: renderIndices,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: [
        { slot: top, firstIndex: 0, indexCount: 6 },
        { slot: sides, firstIndex: 6, indexCount: 30 },
      ],
    },
    collision: { positions: new Float32Array(corners.flat()), indices: contactIndices },
  };
}
