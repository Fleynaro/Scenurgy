import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type {
  AssetConstruction,
  AttachmentPort,
  LocalPose,
  SupportPort,
} from "@scenurgy/asset-sdk";

/** Two authorized cosmetic schemes for the unchanged Atlas Kestrel geometry. */
export type KestrelLivery = "survey" | "rescue";

/** @param value - Atlas vocabulary suffix. @returns Qualified authored setting key. */
export const atlasKey = (value: string) => parseSymbol("atlas:" + value, "");

/** @param value - Stable local ship part or port. @returns Canonical local identity. */
const key = (value: string) => parseLocalId(value, "");

/** Immutable selected design identity from the scoped Atlas catalog. */
export const kestrelDesign = atlasKey("kestrel-v1");

/** Offline asset pins, original byte counts and exact materialized geometry costs. */
export const kestrelArtifacts = [
  {
    digest: "5aba8b1b54760f35286752a2f6959451191882b913277f8ed330cb5c0651215b",
    sourceBytes: 116624,
    triangles: 1356,
    geometryBytes: 105768,
    deviation: 0,
  },
  {
    digest: "e166775f8fceb9b645d65006308d66dea7399de11663e23a3465c61a0ddadb44",
    sourceBytes: 53132,
    triangles: 540,
    geometryBytes: 42120,
    deviation: 0.42,
  },
] as const;

/** Independent approval for a visible node and its conservative local collision proxy. */
interface PartApproval {
  /** Exact glTF node name and persistent part ID. */ readonly id: string;
  /** Semantic type owned by Atlas. */ readonly type: string;
  /** Local translation from the hull root. */ readonly translation: Vec3;
  /** Inclusive part-local extent for the authored collision approximation. */ readonly bounds: readonly [
    Vec3,
    Vec3,
  ];
  /** Material category bound uniformly to this physical stock. */ readonly material:
    | "enamel"
    | "glass"
    | "cargo"
    | "alloy"
    | "emitter";
}

/** Exact sidecar approved separately from the imported source bytes. */
const parts: readonly PartApproval[] = [
  {
    id: "hull",
    type: "Hull",
    translation: [0, 0, 0],
    bounds: [
      [-1.38, 0.61, -4.25],
      [1.38, 2.29, 5],
    ],
    material: "enamel",
  },
  {
    id: "canopy",
    type: "Canopy",
    translation: [0.29, 2.03, 2.03],
    bounds: [
      [-0.62, -0.1, -1.43],
      [0.62, 0.97, 1.56],
    ],
    material: "glass",
  },
  {
    id: "freight",
    type: "CargoPod",
    translation: [-1.54, 1.46, -0.92],
    bounds: [
      [-0.46, -0.44, -2.24],
      [0.46, 0.54, 2.27],
    ],
    material: "cargo",
  },
  {
    id: "servicePod",
    type: "CargoPod",
    translation: [1.59, 1.38, -1.55],
    bounds: [
      [-0.41, -0.39, -1.55],
      [0.41, 0.38, 1.54],
    ],
    material: "alloy",
  },
  {
    id: "portDrive",
    type: "Drive",
    translation: [-0.81, 1.4, -3.75],
    bounds: [
      [-0.48, -0.48, -1.25],
      [0.48, 0.56, 1.25],
    ],
    material: "alloy",
  },
  {
    id: "starDrive",
    type: "Drive",
    translation: [0.8, 1.42, -3.77],
    bounds: [
      [-0.45, -0.43, -1.23],
      [0.45, 0.53, 1.07],
    ],
    material: "alloy",
  },
  {
    id: "portEmitter",
    type: "Emitter",
    translation: [-0.81, 1.44, -4.94],
    bounds: [
      [-0.255, -0.25, -0.05],
      [0.255, 0.25, 0.05],
    ],
    material: "emitter",
  },
  {
    id: "starEmitter",
    type: "Emitter",
    translation: [0.8, 1.46, -4.94],
    bounds: [
      [-0.23, -0.23, -0.05],
      [0.23, 0.23, 0.05],
    ],
    material: "emitter",
  },
  {
    id: "portFoot",
    type: "LandingFoot",
    translation: [-1.3, 0.38, -2.49],
    bounds: [
      [-0.24, -0.38, -0.54],
      [0.24, 0.36, 0.54],
    ],
    material: "alloy",
  },
  {
    id: "starFoot",
    type: "LandingFoot",
    translation: [1.23, 0.38, -2.39],
    bounds: [
      [-0.23, -0.38, -0.52],
      [0.23, 0.36, 0.53],
    ],
    material: "alloy",
  },
  {
    id: "noseFoot",
    type: "LandingFoot",
    translation: [0.08, 0.41, 2.58],
    bounds: [
      [-0.21, -0.41, -0.36],
      [0.21, 0.5, 0.62],
    ],
    material: "alloy",
  },
  {
    id: "collar",
    type: "DockingCollar",
    translation: [1.22, 1.64, 0.47],
    bounds: [
      [-0.155, -0.32, -0.61],
      [0.155, 0.32, 0.61],
    ],
    material: "cargo",
  },
  {
    id: "dorsal",
    type: "DorsalFairing",
    translation: [-0.29, 2.27, -1.58],
    bounds: [
      [-0.39, -0.3, -1.74],
      [0.39, 0.37, 1.49],
    ],
    material: "enamel",
  },
];

const hull = key("hull");
const upright = [0, 0, 0, 1] as const;

/**
 * @param a - Lower approved extent of one body component.
 * @param b - Upper approved extent, in the same part frame.
 * @returns Local center and full XYZ sizes for the independent collider policy.
 */
function box(a: Vec3, b: Vec3): { readonly center: Vec3; readonly size: Vec3 } {
  return {
    center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    size: [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
  };
}

/**
 * @param part - Structural material from the exact authored design.
 * @param livery - Selected authorized finish, independent of shape and mechanics.
 * @returns Stable appearance suffix for the material slot.
 */
function treatment(part: PartApproval, livery: KestrelLivery): string {
  if (part.material === "enamel") return livery === "survey" ? "surveyEnamel" : "rescueEnamel";
  if (part.material === "cargo") return livery === "survey" ? "ochreCargo" : "arcticCargo";
  return part.material;
}

/**
 * Resolve the approved static construction. Geometry import independently
 * checks these poses and slot bindings against the original artifact.
 * @param livery - Exact cosmetic variant requested by the host.
 * @returns Pinned static body, geometry interfaces and authored LOD declarations.
 */
export async function kestrelConstruction(livery: KestrelLivery): Promise<AssetConstruction> {
  const supports: readonly SupportPort[] = parts
    .filter((part) => part.type === "LandingFoot")
    .map((part) => ({
      id: key(part.id + ".landing"),
      part: key(part.id),
      contract: atlasKey("landingSupport"),
      version: 1,
      // The pad's bottom patch is the pad's preserved underside in each LOD.
      pose: { position: [0, part.bounds[0][1], 0], rotation: upright },
      required: true,
      tolerance: 0.003,
      mode: "requiresSupport",
      loadNewtons: 8500,
    }));
  const attachments: readonly AttachmentPort[] = [
    {
      id: key("dock"),
      part: key("collar"),
      contract: atlasKey("staticDocking"),
      version: 1,
      // Rotate +Z toward +X, perpendicular to the actual collar face.
      pose: { position: [0.155, 0, 0], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
      required: true,
      tolerance: 0.005,
    },
  ];
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: { min: [-2, 0, -5], max: [2, 3, 5] },
    parts: parts.map((part) => ({
      id: key(part.id),
      type: atlasKey(part.type),
      ...(part.id === hull ? {} : { parent: hull }),
      pose: { position: part.translation, rotation: upright },
    })),
    slots: parts.map((part) => ({
      id: key(part.id + ".finish"),
      part: key(part.id),
      substance: atlasKey(part.material),
      appearance: atlasKey(treatment(part, livery)),
      // The dark sealed canopy is a visible opaque exterior in this
      // static edition. It does not describe a transparent interior.
      optical: { kind: "opaque" },
    })),
    supports,
    attachments,
    body: { kind: "static" },
    colliders: parts.map((part) => {
      const { center, size } = box(...part.bounds);
      return {
        id: key(part.id + ".solid"),
        part: key(part.id),
        response: "solid",
        pose: { position: center, rotation: upright } satisfies LocalPose,
        shape: { kind: "box", size },
      };
    }),
    fracture: {
      kind: "whole",
      recipe: await canonicalHash([
        "atlas.kestrel.whole.v1",
        kestrelArtifacts.map((row) => row.digest),
        parts,
      ]),
    },
    lods: kestrelArtifacts.map((artifact, level) => ({
      level,
      deviation: artifact.deviation,
      maxTriangles: artifact.triangles,
      maxBytes: artifact.geometryBytes,
      exactParts: parts.map((part) => key(part.id)),
      ports: [...attachments, ...supports].map((port) => port.id),
    })),
  };
}
