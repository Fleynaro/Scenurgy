import { ContractFault, freezeData, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { DurableId, LocalId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";

export const hallStairVersion = "settlement:straight-hall-stair/v1";

/** This edition has one level landing after the final rise, not an extra sixteenth going.
 * SI dyadic dimensions are deliberate: GPU floats preserve every seam exactly at accepted anchors. */
export const hallStairProfile = freezeData({
  version: hallStairVersion,
  coordinateQuantumMm: 62.5,
  maxAbsAnchorMm: 65_536_000,
  firstRiserXmm: 3_000,
  centerZmm: -3_500,
  widthMm: 1_500,
  rises: 16,
  riseMm: 187.5,
  goingMm: 312.5,
  landingDepthMm: 1_250,
  slots: ["stone", "timber"],
  detail: "single-reference-level",
  optics: "opaque-static-exterior",
  contact: "welded-concave-boundary-no-ramp",
  support: "continuous-level-substrate",
  fracture: "not-fracturable",
} as const);

/** Origin of the HALL at its finished west threshold. Local +X climbs, +Y is up. */
export interface HallStairRequest {
  readonly frame: DurableId;
  readonly westMm: number;
  readonly floorMm: number;
  readonly centerZmm: number;
}
export interface StairPartRange {
  readonly id: LocalId;
  readonly firstIndex: number;
  readonly indexCount: number;
}
export interface HallStairPart extends StairPartRange {
  readonly slot: LocalId;
}
export interface HallStair {
  readonly version: typeof hallStairVersion;
  readonly frame: DurableId;
  readonly geometry: GeometryBatch & { readonly indices: Uint16Array };
  readonly parts: readonly HallStairPart[];
  /** A single welded static concave boundary. Taking its convex hull covers the real risers. */
  readonly collision: {
    readonly positions: Float32Array;
    readonly indices: Uint16Array;
    readonly solids: readonly StairPartRange[];
  };
}
export interface HallStairOptions {
  /** Optional host span; never start a span or format a structured log per face. */
  readonly observe?: (
    phase: "settlement.hall_stair.build" | "settlement.hall_stair.verify",
  ) => Pick<OperationObservation, "finish">;
}
/** Closed supported horizontal rectangle, in surveyed FRAME-space millimetres read from triangles. */
export interface HallStairTread {
  readonly fromXmm: number;
  readonly toXmm: number;
  readonly yMm: number;
  readonly minZmm: number;
  readonly maxZmm: number;
}
export interface VerifiedHallStair {
  readonly kind: "Verified";
  readonly riserCount: number;
  readonly riseMm: number;
  readonly goingMm: number;
  readonly totalRiseMm: number;
  readonly clearWidthMm: number;
  readonly landingDepthMm: number;
  readonly treads: readonly HallStairTread[];
}
export type HallStairVerification =
  | VerifiedHallStair
  | {
      readonly kind: "Rejected";
      readonly reason: "Provenance" | "RenderBoundary" | "ContactBoundary" | "Flight";
    };

/** @param request - Hall anchor in millimetres. Reject instead of snapping or accepting lost precision. */
export function checkStairAnchor(request: HallStairRequest): void {
  parseDurableId(request.frame, "/hall-stair/frame");
  const u = hallStairProfile.coordinateQuantumMm;
  for (const value of [request.westMm, request.floorMm, request.centerZmm])
    if (!Number.isSafeInteger(value / u) || Math.abs(value) > hallStairProfile.maxAbsAnchorMm)
      throw new ContractFault(
        "InvalidRequirement",
        "/hall-stair/anchor",
        "Unrepresentable hall stair anchor",
      );
}

/** A convex *boundary face*, in integer ticks (1/16 metre), not a required diagonal or mesh.
 * A side strip has an extra collinear corner where the adjacent lower tread meets its side edge. */
export interface StairPatch {
  readonly ring: readonly Vec3[];
  readonly normal: Vec3;
}
export interface StairPart {
  readonly id: LocalId;
  readonly slot: LocalId;
  readonly patches: readonly StairPatch[];
  /** Tread ordinal is absent on the risers, sides, terminal end and underside. */
  readonly tread?: number;
}

const partId = (s: string) => parseLocalId(s, "/hall-stair/part");
const p = hallStairProfile,
  u = p.coordinateQuantumMm;
const part = (
  name: string,
  slot: string,
  patches: readonly StairPatch[],
  tread?: number,
): StairPart => ({
  id: partId(name),
  slot: partId(slot),
  patches,
  ...(tread === undefined ? {} : { tread }),
});

/** Describe the complete boundary of the UNION: two neighboring tread volumes have no shared
 * interior collision walls. Unlike a sloping ramp, each rise and going remains probeable.
 * @returns A fixed number of bounded polygons. The package has no runtime World dependence. */
function describeBoundary(): readonly StairPart[] {
  const parts: StairPart[] = [],
    base: StairPatch[] = [],
    south: StairPatch[] = [],
    north: StairPatch[] = [];
  const z0 = (p.centerZmm - p.widthMm / 2) / u,
    z1 = (p.centerZmm + p.widthMm / 2) / u;
  const run = p.goingMm / u,
    rise = p.riseMm / u,
    origin = p.firstRiserXmm / u;
  for (let i = 0; i < p.rises; i++) {
    const last = i === p.rises - 1,
      name = String(i + 1).padStart(2, "0");
    const x = origin + i * run,
      next = x + (last ? p.landingDepthMm / u : run);
    const low = i * rise,
      high = low + rise;
    parts.push(
      part("riser-" + name, "stone", [
        {
          normal: [-1, 0, 0],
          ring: [
            [x, low, z0],
            [x, low, z1],
            [x, high, z1],
            [x, high, z0],
          ],
        },
      ]),
    );
    parts.push(
      part(
        last ? "upper-landing" : "tread-" + name,
        "timber",
        [
          {
            normal: [0, 1, 0],
            ring: [
              [x, high, z0],
              [x, high, z1],
              [next, high, z1],
              [next, high, z0],
            ],
          },
        ],
        i,
      ),
    );
    base.push({
      normal: [0, -1, 0],
      ring: [
        [x, 0, z0],
        [next, 0, z0],
        [next, 0, z1],
        [x, 0, z1],
      ],
    });
    // Fan from the lower RIGHT corner, not the collinear side. Giving both adjacent strips the
    // same half-edge endpoints avoids a topological T-junction at every intermediate tread.
    const section: [number, number][] = [
      [next, 0],
      [next, high],
      [x, high],
    ];
    if (i > 0) section.push([x, low]);
    section.push([x, 0]);
    north.push({ normal: [0, 0, 1], ring: section.map(([a, b]) => [a, b, z1]) });
    south.push({
      normal: [0, 0, -1],
      ring: [section[0], ...section.slice(1).reverse()].map((q) => {
        if (!q) throw Error("Empty pinned stair section");
        return [q[0], q[1], z0];
      }),
    });
    if (last)
      parts.push(
        part("end", "stone", [
          {
            normal: [1, 0, 0],
            ring: [
              [next, 0, z0],
              [next, high, z0],
              [next, high, z1],
              [next, 0, z1],
            ],
          },
        ]),
      );
  }
  return [
    ...parts,
    part("side-south", "stone", south),
    part("side-north", "stone", north),
    part("base", "stone", base),
  ];
}
export const stairBoundary = freezeData(describeBoundary());

export const stairCounts = Object.freeze(
  (() => {
    const unique = new Set<string>();
    let indices = 0,
      visibleVertices = 0;
    for (const group of stairBoundary)
      for (const { ring } of group.patches) {
        for (const point of ring) unique.add(point.join(","));
        indices += 3 * (ring.length - 2);
        visibleVertices += ring.length;
      }
    return { indices, visibleVertices, contactVertices: unique.size };
  })(),
);

/** @param point - Hall-local integer ticks. @param request - Surveyed origin.
 * @returns World-frame metre coordinates exactly representable in the output Float32Array. */
export function toMetres(point: Vec3, request: HallStairRequest): Vec3 {
  return [
    (request.westMm + point[0] * u) / 1000,
    (request.floorMm + point[1] * u) / 1000,
    (request.centerZmm + point[2] * u) / 1000,
  ];
}

/** Start a best-effort aggregate observation, never turn an exporter outage into a geometry fault.
 * @param options - Diagnostics owner. @param phase - Fixed low-cardinality phase name. */
export function observeStair(
  options: HallStairOptions,
  phase: "settlement.hall_stair.build" | "settlement.hall_stair.verify",
) {
  try {
    return options.observe?.(phase);
  } catch {
    return undefined;
  }
}
