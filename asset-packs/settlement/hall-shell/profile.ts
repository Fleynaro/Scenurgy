import { ContractFault, freezeData, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { ArchitecturalPrism, PrismBuffers, PrismPose } from "../geometry/prism-mesh";

export const hallShellVersion = "settlement:two-storey-hall/v1";
/** Physical dimensions are authored in mm on a 62.5 mm lattice. The CPU/upload boundary is metres. */
type Range = readonly [low: number, high: number];
type Slot = "stone" | "plaster" | "timber" | "slate";
type Section = ArchitecturalPrism["section"];

/** @param id - Stable construction key. @param slot - Surface material binding.
 * @param x - Extrusion interval. @param z - Horizontal interval. @param y - Vertical interval.
 * @returns A convex closed rectangular body. The lower/west coordinate need not be zero. */
function box(id: string, slot: Slot, x: Range, z: Range, y: Range): ArchitecturalPrism {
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
/** @param id - Local semantic part. @param slot - Surface binding. @param x - Extrusion interval.
 * @param section - Strict convex polygon, CCW as (Z,Y). @returns A solid wedge or gable. */
const prism = (id: string, slot: Slot, x: Range, section: Section): ArchitecturalPrism => ({
  id,
  slot,
  x0: x[0],
  x1: x[1],
  section,
});

/** A wall with actual unglazed windows: sill/head run horizontally, while the centre height band
 * is split into solid piers. This representation leaves the aperture open on both sides, unlike
 * painting windows on full wall colliders. Side and end walls share the same description.
 * @param name - Stable bay name. @param side - Select the longitudinal (X) instead of end (Z) axis.
 * @param thick - Fixed wall thickness interval perpendicular to its length. @param span - Along-wall limits.
 * @param y - Level datum. @param holes - Sorted, disjoint ranges; openings are 1.25m high.
 * @returns Construction prisms ordered from apron to lintel and then from low to high along the wall. */
function windowBay(
  name: string,
  side: boolean,
  thick: Range,
  span: Range,
  y: number,
  holes: readonly Range[],
): ArchitecturalPrism[] {
  const wall = (id: string, slot: Slot, along: Range, vertical: Range) => {
    const h: Range = [vertical[0] + y, vertical[1] + y];
    return side
      ? box(name + "-" + id, slot, along, thick, h)
      : box(name + "-" + id, slot, thick, along, h);
  };
  const out = [
    wall("apron", "plaster", span, [0, 875]),
    wall("sill", "timber", span, [875, 1000]),
    wall("head", "timber", span, [2250, 2375]),
    wall("spandrel", "plaster", span, [2375, 2750]),
  ];
  let previous = span[0];
  for (const [i, [lo, hi]] of holes.entries()) {
    out.push(
      wall("pier" + String(i), "plaster", [previous, lo - 125], [1000, 2250]),
      wall("left" + String(i), "timber", [lo - 125, lo], [1000, 2250]),
      wall("right" + String(i), "timber", [hi, hi + 125], [1000, 2250]),
    );
    previous = hi + 125;
  }
  out.push(wall("end", "plaster", [previous, span[1]], [1000, 2250]));
  return out;
}

const west = [0, 250] as const,
  east = [15750, 16000] as const,
  depth = [250, 15750] as const,
  south = [-7000, -6750] as const,
  north = [6750, 7000] as const;
const lowerTop = 0,
  upperTop = 3000;
/** Cut completely through the 250 mm upper slab. The stair owns its last complete tread/landing
 * up to X=8937.5, not one co-positioned face on top of a concealed full-width deck. */
export const hallStairwell = freezeData({
  minXmm: 2000,
  maxXmm: 8937.5,
  minZmm: -4500,
  maxZmm: -2500,
} as const);
const h = hallStairwell;
const slabs: ArchitecturalPrism[] = [
  box("ground-floor", "stone", [0, 16000], [-7000, 7000], [-250, lowerTop]),
  box("upper-west", "timber", [250, h.minXmm], [-6750, 6750], [2750, upperTop]),
  box("upper-east", "timber", [h.maxXmm, 15750], [-6750, 6750], [2750, upperTop]),
  box("upper-south", "timber", [h.minXmm, h.maxXmm], [-6750, h.minZmm], [2750, upperTop]),
  box("upper-north", "timber", [h.minXmm, h.maxXmm], [h.maxZmm, 6750], [2750, upperTop]),
];

/** Trim/rails are real pieces outside the clear well, not a collider across the upper exit.
 * @returns U-shaped guard with both ends terminating exactly at the landing; the east end stays open. */
function rails(): ArchitecturalPrism[] {
  const parts = [
    box(
      "guard-west",
      "timber",
      [h.minXmm - 125, h.minXmm],
      [h.minZmm - 125, h.maxZmm + 125],
      [4000, 4125],
    ),
  ];
  for (const [name, range] of [
    ["south", [h.minZmm - 125, h.minZmm]],
    ["north", [h.maxZmm, h.maxZmm + 125]],
  ] as const) {
    parts.push(box("guard-" + name, "timber", [h.minXmm, h.maxXmm], range, [4000, 4125]));
    for (const [i, x] of [h.minXmm - 125, 4250, 6500, h.maxXmm - 125].entries())
      parts.push(box("guard-" + name + String(i), "timber", [x, x + 125], range, [upperTop, 4000]));
  }
  return parts;
}

/** @param name - Gable identity. @param depthRange - West or east facade thickness.
 * @returns Two plaster cheek panels and one real, not coplanar, central timber kingpost. */
function gable(name: string, depthRange: Range): ArchitecturalPrism[] {
  return [
    prism(name + "-gable-south", "plaster", depthRange, [
      [-7000, 6000],
      [-500, 6000],
      [-500, 8437.5],
    ]),
    prism(name + "-kingpost", "timber", depthRange, [
      [-500, 6000],
      [500, 6000],
      [500, 8437.5],
      [0, 8625],
      [-500, 8437.5],
    ]),
    prism(name + "-gable-north", "plaster", depthRange, [
      [500, 6000],
      [7000, 6000],
      [500, 8437.5],
    ]),
  ];
}
const sideWindows: readonly Range[] = [
  [2000, 4000],
  [7000, 9000],
  [12000, 14000],
];
const endWindows: readonly Range[] = [
  [-5000, -3000],
  [-1000, 1000],
  [3000, 5000],
];
const solids: ArchitecturalPrism[] = [
  ...slabs,
  ...rails(),
  ...windowBay("west-south", false, west, [-7000, -1000], 0, [[-5000, -3000]]),
  ...windowBay("west-north", false, west, [1000, 7000], 0, [[3000, 5000]]),
  box("jamb-south", "timber", west, [-1000, -750], [0, 2250]),
  box("jamb-north", "timber", west, [750, 1000], [0, 2250]),
  box("door-head", "timber", west, [-1000, 1000], [2250, 2500]),
  box("door-infill", "plaster", west, [-1000, 1000], [2500, 2750]),
  ...windowBay("west-upper", false, west, [-7000, 7000], upperTop, endWindows),
  ...gable("west", west),
  ...gable("east", east),
  // Separate north-east storage bay at ground level; the gaps below the door head are physical.
  // The main ascent stays on the south side. This shell does not by itself certify a route to
  // every storage point, seat, or future cabinet.
  box("storage-west", "plaster", [10750, 11000], [2125, 6750], [0, 2750]),
  box("storage-south-left", "plaster", [10750, 12500], [1875, 2125], [0, 2750]),
  box("storage-south-right", "plaster", [13750, 15750], [1875, 2125], [0, 2750]),
  box("storage-door-head", "timber", [12500, 13750], [1875, 2125], [2250, 2750]),
  // Joining 3:8 roof pitches over the ridge makes two closed solids, not a solid triangular attic.
  // At ±7 m the underside bears on the 6 m wall; 0.5 m eaves shade each facade.
  prism(
    "roof-south",
    "slate",
    [-500, 16500],
    [
      [-7500, 5812.5],
      [0, 8625],
      [0, 8875],
      [-7500, 6062.5],
    ],
  ),
  prism(
    "roof-north",
    "slate",
    [-500, 16500],
    [
      [0, 8625],
      [7500, 5812.5],
      [7500, 6062.5],
      [0, 8875],
    ],
  ),
];
for (const [level, y] of [
  ["lower", lowerTop],
  ["upper", upperTop],
] as const) {
  for (const [name, thickness] of [
    ["south", south],
    ["north", north],
  ] as const) {
    solids.push(
      ...windowBay(name + "-" + level, true, thickness, depth, y, sideWindows),
      box(name + "-band-" + level, "timber", depth, thickness, [y + 2750, y + 3000]),
    );
  }
  solids.push(
    ...windowBay("east-" + level, false, east, [-7000, 7000], y, endWindows),
    box("west-band-" + level, "timber", west, [-7000, 7000], [y + 2750, y + 3000]),
    box("east-band-" + level, "timber", east, [-7000, 7000], [y + 2750, y + 3000]),
  );
}

/** Immutable plain input for catalog hashing. A changed dimension or solid is a different recipe. */
export const hallShellProfile = freezeData({
  version: hallShellVersion,
  planDepthMm: 16000,
  planWidthMm: 14000,
  levelRiseMm: upperTop,
  slabThicknessMm: 250,
  opening: hallStairwell,
  entryWidthMm: 1500,
  entryHeightMm: 2250,
  eaveOverhangMm: 500,
  /** 125 mm anchor, 62.5 mm dimensions, including 8937.5 mm stair/deck join, survive Float32. */
  anchorQuantumMm: 125,
  maxAbsAnchorMm: 65_536_000,
  slots: ["stone", "plaster", "timber", "slate"],
  policy: {
    detail: "one-reference-level",
    contact: "closed-static-solids",
    optics: "opaque-solids-unglazed-openings",
    fracture: "none-in-this-edition",
    attachments: "west-portal-lower-landing-upper-deck",
  },
  solids,
} as const);
export interface HallShellRequest extends PrismPose {
  readonly frame: DurableId;
}
export interface HallShell extends PrismBuffers {
  readonly version: typeof hallShellVersion;
  readonly frame: DurableId;
}
export interface HallShellOptions {
  /** Caller owns trace context and child lifecycle; export is best effort, never authority. */
  readonly observe?: (
    name: "settlement.hall_shell.build" | "settlement.hall_shell.verify",
  ) => Pick<OperationObservation, "finish">;
}
export type HallShellVerification =
  | {
      readonly kind: "Verified";
      readonly levels: 2;
      readonly storeyRiseMm: number;
      readonly doorWidthMm: number;
      readonly doorHeightMm: number;
      readonly opening: typeof hallStairwell;
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "Provenance" | "RenderShell" | "ContactShell" | "Stairwell";
    };

/** @param request - Exact frame-space finished west threshold in millimetres.
 * @throws ContractFault on unsafe/non-lattice anchors: reject rather than rounding a landing. */
export function checkHallAnchor(request: HallShellRequest): void {
  parseDurableId(request.frame, "/hall/frame");
  for (const mm of [request.westMm, request.floorMm, request.centerZmm])
    if (
      !Number.isSafeInteger(mm) ||
      Math.abs(mm) > hallShellProfile.maxAbsAnchorMm ||
      mm % hallShellProfile.anchorQuantumMm
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/hall/anchor",
        "Expected an exact bounded 125mm lattice anchor",
      );
}
