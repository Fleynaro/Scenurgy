import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";

/** @param suffix - Meridian vocabulary item. @returns Fully qualified identity, never a display alias. */
export const meridianKey = (suffix: string) => parseSymbol("meridian:" + suffix, "");
/** Only this edition is installed; shape is not a seed-dependent design variation. */
export const tidemarkDesign = meridianKey("tidemark-v1");
/** Fixed original hashes and independent byte/triangle allocations for each emitted level. */
export const tidemarkArtifacts = [
  {
    digest: "01db03b60156bc052db7e5baab36b9b3e5a24d34cc10bccfb5403e412d2d2a5c",
    sourceBytes: 47592,
    triangles: 556,
    geometryBytes: 43368,
  },
  {
    digest: "f46828e36b0ed58127954bd6293d2e9fcacbb4ecaa6ebf8a9e6961f901c64ed5",
    sourceBytes: 25120,
    triangles: 268,
    geometryBytes: 20904,
  },
] as const;

/** Exactly two cosmetic selections; they do not convey a different subject or silhouette. */
export type TidemarkFinish = "postal" | "harbor";
const local = (name: string) => parseLocalId(name, "");
const pose = (position: Vec3): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
/** Approved part-local extents, not learned from the GLB being validated. */
interface Part {
  readonly id: string;
  readonly type: string;
  readonly origin: Vec3;
  readonly min: Vec3;
  readonly max: Vec3;
  readonly substance: string;
}
const parts: readonly Part[] = [
  {
    id: "bridge",
    type: "BridgeDeck",
    origin: [0, 0, 0],
    min: [-1.8, 0.75, -1.5],
    max: [1.8, 1.45, 1.5],
    substance: "lacquer",
  },
  ...([-1.65, 1.65] as const).map(
    (x): Part => ({
      id: x < 0 ? "portRunner" : "starRunner",
      type: "FloatRunner",
      origin: [x, 0, 0],
      min: [-0.6, 0, -3.5],
      max: [0.6, 1.18, 3.5],
      substance: "alloy",
    }),
  ),
  {
    id: "wheelhouse",
    type: "Wheelhouse",
    origin: [0, 1.32, 0.42],
    min: [-1.2, -0.12, -0.82],
    max: [1.2, 0.88, 1.0],
    substance: "sealedGlass",
  },
  {
    id: "mailChest",
    type: "MailCompartment",
    origin: [0, 1.43, -1.1],
    min: [-0.8, -0.28, -0.36],
    max: [0.8, 0.28, 0.36],
    substance: "lacquer",
  },
];
/** @param finish - Approved paint option. @returns Immutable source-frame declarations after sealing by the SDK. */
export async function tidemarkConstruction(finish: TidemarkFinish): Promise<AssetConstruction> {
  const root = local("bridge");
  const supports = parts
    .filter((p) => p.type === "FloatRunner")
    .map((p) => ({
      id: local(p.id + ".landing"),
      part: local(p.id),
      contract: meridianKey("landingSupport"),
      version: 1,
      pose: pose([0, 0, 0]),
      required: true,
      tolerance: 0.003,
      mode: "requiresSupport" as const,
      loadNewtons: 6500,
    }));
  return {
    schemaVersion: 1,
    accuracy: "exact",
    bounds: { min: [-2.25, 0, -3.5], max: [2.25, 2.2, 3.5] },
    parts: parts.map((p) => ({
      id: local(p.id),
      type: meridianKey(p.type),
      ...(p.id === "bridge" ? {} : { parent: root }),
      pose: pose(p.origin),
    })),
    slots: parts.map((p) => ({
      id: local(p.id + ".finish"),
      part: local(p.id),
      substance: meridianKey(p.substance),
      appearance: meridianKey(p.substance === "lacquer" ? finish : p.substance),
      optical: { kind: "opaque" },
    })),
    supports,
    attachments: [],
    body: { kind: "static" },
    // The runs are distinct conservative shape proxies. A single hull box
    // would physically fill the intentionally open channel under the deck.
    colliders: parts.map((p) => ({
      id: local(p.id + ".solid"),
      part: local(p.id),
      response: "solid",
      pose: pose([(p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2]),
      shape: { kind: "box", size: [p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]] },
    })),
    fracture: {
      kind: "whole",
      recipe: await canonicalHash([
        "meridian.tidemark.whole.v1",
        tidemarkArtifacts.map((x) => x.digest),
        parts,
      ]),
    },
    lods: tidemarkArtifacts.map((artifact, level) => ({
      level,
      // Coarse chords replace only curved corners (max 0.18 m radius);
      // polygon stations and all grounding interfaces remain unchanged.
      deviation: level === 0 ? 0 : 0.18,
      maxTriangles: artifact.triangles,
      maxBytes: artifact.geometryBytes,
      exactParts: parts.map((p) => local(p.id)),
      ports: supports.map((s) => s.id),
    })),
  };
}
