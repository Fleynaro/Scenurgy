import { ContractFault, freezeData, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, LocalId } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Changing coordinates, topology, slots, or the meaning of the port requires a new edition. */
export const cottageShellVersion = "settlement:gable-cottage/v1";
export type CottageSlot = "stone" | "plaster" | "timber" | "slate";
/** A counterclockwise local (Z,Y) ring in millimetres, as seen from west looking east. */
export type Section = readonly (readonly [zMm: number, yMm: number])[];
/** A convex, closed piece of construction. A hole is an absence of solids, not a transparent face. */
export interface Prism {
  readonly id: string;
  readonly slot: CottageSlot;
  readonly x0: number;
  readonly x1: number;
  readonly section: Section;
}

/** @param id - Stable local semantic part key. @param slot - Actual material assignment.
 * @param x - Ordered depth bounds in local millimetres. @param z - Horizontal span in mm.
 * @param y - Vertical span in mm. @returns One CCW rectangular profile. */
function box(
  id: string,
  slot: CottageSlot,
  x: readonly [number, number],
  z: readonly [number, number],
  y: readonly [number, number],
): Prism {
  return {
    id,
    slot,
    x0: x[0],
    x1: x[1],
    section: [
      [z[0], y[0]],
      [z[1], y[0]],
      [z[1], y[1]],
      [z[0], y[1]],
    ],
  };
}

const front = [0, 250] as const,
  back = [5750, 6000] as const;
/** Split each side around a real unglazed window; none of the four surrounding solids crosses its void.
 * @param name - Stable side of the house. @param z - Thickness of that exterior wall in local mm.
 * @returns Closed sections; sill and head are structural timber rather than painted plaster. */
function side(name: "south" | "north", z: readonly [number, number]): readonly Prism[] {
  return [
    box(name + "-left", "plaster", [250, 2000], z, [0, 3000]),
    box(name + "-right", "plaster", [4000, 5750], z, [0, 3000]),
    box(name + "-apron", "plaster", [2000, 4000], z, [0, 875]),
    box(name + "-sill", "timber", [2000, 4000], z, [875, 1000]),
    box(name + "-head", "timber", [2000, 4000], z, [2250, 2500]),
    box(name + "-infill", "plaster", [2000, 4000], z, [2500, 3000]),
  ];
}
const solids: readonly Prism[] = [
  box("floor", "stone", [0, 6000], [-4000, 4000], [-125, 0]),
  box("west-south", "plaster", front, [-4000, -1000], [0, 2750]),
  box("west-north", "plaster", front, [1000, 4000], [0, 2750]),
  box("jamb-south", "timber", front, [-1000, -750], [0, 2250]),
  box("jamb-north", "timber", front, [750, 1000], [0, 2250]),
  box("door-head", "timber", front, [-1000, 1000], [2250, 2500]),
  box("door-infill", "plaster", front, [-1000, 1000], [2500, 2750]),
  box("gable-tie", "timber", front, [-4000, 4000], [2750, 3000]),
  // The kingpost is part of the enclosed gable, not a coplanar overlay that flickers at grazing angles.
  {
    id: "gable-south",
    slot: "plaster",
    x0: 0,
    x1: 250,
    section: [
      [-4000, 3000],
      [-250, 3000],
      [-250, 4875],
    ],
  },
  {
    id: "kingpost",
    slot: "timber",
    x0: 0,
    x1: 250,
    section: [
      [-250, 3000],
      [250, 3000],
      [250, 4875],
      [0, 5000],
      [-250, 4875],
    ],
  },
  {
    id: "gable-north",
    slot: "plaster",
    x0: 0,
    x1: 250,
    section: [
      [250, 3000],
      [4000, 3000],
      [250, 4875],
    ],
  },
  box("east-wall", "plaster", back, [-4000, 4000], [0, 3000]),
  {
    id: "east-gable",
    slot: "plaster",
    x0: 5750,
    x1: 6000,
    section: [
      [-4000, 3000],
      [4000, 3000],
      [0, 5000],
    ],
  },
  ...side("south", [-4000, -3750]),
  ...side("north", [3750, 4000]),
  // The underside is a real pitched plane. At Z = ±4m it sits on the 3m wall, while the eaves
  // extend half a metre past it. Two wedges meet at the ridge without blocking the room below.
  {
    id: "roof-south",
    slot: "slate",
    x0: -500,
    x1: 6500,
    section: [
      [-4500, 2750],
      [0, 5000],
      [0, 5250],
      [-4500, 3000],
    ],
  },
  {
    id: "roof-north",
    slot: "slate",
    x0: -500,
    x1: 6500,
    section: [
      [0, 5000],
      [4500, 2750],
      [4500, 3000],
      [0, 5250],
    ],
  },
];

/** JSON-safe immutable edition presented to the catalog. Include the shapes, not just their label. */
export const cottageShellProfile = freezeData({
  version: cottageShellVersion,
  coordinateQuantumMm: 125,
  maxAbsAnchorMm: 65_536_000,
  wallDepthMm: 6000,
  wallWidthMm: 8000,
  roofOverhangMm: 500,
  entryWidthMm: 1500,
  entryHeightMm: 2250,
  wallThicknessMm: 250,
  entryProofReachMm: 1000,
  ridgeHeightMm: 5250,
  slots: ["stone", "plaster", "timber", "slate"],
  policy: {
    detail: "single-reference-level",
    surfaceOptics: "opaque-solids-unglazed-windows",
    contact: "closed-static-convex-pieces",
    fracture: "no-fracture-in-this-edition",
    support: "continuous-planar-substrate",
    attachment: "open-west-threshold",
  },
  solids,
} as const);

/** The anchor is the centre of the west opening at the FINISHED floor surface, not the centre of a plot. */
export interface CottageShellRequest {
  readonly frame: DurableId;
  readonly westMm: number;
  readonly floorMm: number;
  readonly centerZmm: number;
}
/** Geometry and contact indices have separate vertex addressing; only their semantic part keys agree. */
export interface CottagePartRange {
  readonly id: LocalId;
  readonly firstIndex: number;
  readonly indexCount: number;
}
export interface CottageRenderPart extends CottagePartRange {
  readonly slot: LocalId;
}
export interface CottageContactMesh {
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
  /** Each contiguous range is one closed convex solid, not one monolithic convex hull. */
  readonly solids: readonly CottagePartRange[];
}
/** Owned transient frame-space metre buffers. Do not store these mutable views directly in World. */
export interface CottageShell {
  readonly version: typeof cottageShellVersion;
  readonly frame: DurableId;
  readonly geometry: GeometryBatch & { readonly indices: Uint16Array };
  readonly parts: readonly CottageRenderPart[];
  readonly collision: CottageContactMesh;
}
export interface CottageShellOptions {
  /** The caller owns the parent span. One operation per build/check, never per primitive or triangle. */
  readonly observe?: (
    phase: "settlement.cottage.build" | "settlement.cottage.verify",
  ) => Pick<OperationObservation, "finish">;
}
export type CottageShellVerification =
  | {
      readonly kind: "Verified";
      readonly clearWidthMm: number;
      readonly clearHeightMm: number;
      readonly interiorReachMm: number;
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "Provenance" | "RenderShell" | "ContactShell" | "EntryVolume";
    };

/** @param request - Exact dyadic frame address; all derived vertex values must survive Float32 transport.
 * @throws ContractFault for unrepresentable anchors; the builder never rounds a requested placement. */
export function checkAnchor(request: CottageShellRequest): void {
  parseDurableId(request.frame, "/cottage/frame");
  for (const mm of [request.westMm, request.floorMm, request.centerZmm])
    if (
      !Number.isSafeInteger(mm) ||
      Math.abs(mm) > cottageShellProfile.maxAbsAnchorMm ||
      mm % cottageShellProfile.coordinateQuantumMm
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/cottage/anchor",
        "Expected a representable 125 mm lattice anchor",
      );
}
