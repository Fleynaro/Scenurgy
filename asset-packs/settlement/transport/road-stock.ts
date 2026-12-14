import type { AssetBounds, AssetConstruction, GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  ContractFault,
  freezeData,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { DurableId, QualifiedSymbol, SymbolDefinition, Vec3 } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { roadBearingVersion } from "./bearing";
import { planarRoadDeckVersion } from "./planar-deck";
import { captureRoadChoice, type RoadChoiceScope } from "./road-choice";
import { roadSources, type Grounded, type StockSource } from "./road-stock-source";

export type RoadStockKind = StockSource["kind"];
/** Only this small reference accompanies the SDK construction in an owner's
 * durable recipe. The host stores the actual choice record once, separately. */
export interface RoadStockRecipe {
  readonly version: 1;
  /** Independently retained root receipt digest, scoped to intent and survey. */
  readonly choice: string;
  readonly member: DurableId;
  readonly kind: RoadStockKind;
  /** Actual provider/version, owner pose, descriptor and both qualified streams. */
  readonly partDigest: string;
}

/** One owner, one rigid local metric frame, one independent static body.
 * Geometry and collision are transferable working data, NOT recipe fields. */
export interface RoadStockMember {
  readonly owner: DurableId;
  readonly frame: DurableId;
  readonly kind: RoadStockKind;
  readonly provider: QualifiedSymbol;
  readonly outputType: QualifiedSymbol;
  readonly pose: LocalPose;
  readonly bounds: AssetBounds;
  readonly construction: AssetConstruction & { readonly roadStock: RoadStockRecipe };
  readonly geometry: GeometryBatch;
  readonly collision: RouteMesh;
}

const names = {
  lane: "Lane",
  junction: "Junction",
  bearing: "Bearing",
} as const;
const symbol = (s: string) => parseSymbol("roads:" + s, "");
const provider = (k: RoadStockKind) => symbol("build." + k);
const type = (k: RoadStockKind) => symbol(names[k]);
const local = (s: string) => parseLocalId(s, "");
const zero: LocalPose = freezeData({ position: [0, 0, 0], rotation: [0, 0, 0, 1] });

/** Definitions, not an installed pack. Only the host may link a package and
 * allocate globally disjoint member identities before solving the district. */
export const roadStockSymbols: readonly SymbolDefinition[] = freezeData(
  (["lane", "junction", "bearing"] as const).flatMap((kind): SymbolDefinition[] => [
    { kind: "type", id: type(kind), label: "Road " + kind },
    { kind: "provider", id: provider(kind), label: "Measured road " + kind, outputs: [type(kind)] },
  ]),
);

const relative = (p: Vec3, c: Vec3): Vec3 => [p[0] - c[0], p[1] - c[1], p[2] - c[2]];

/** @param source - Private detached v1 stock in frame metres.
 * @returns The exact centred placement and separate owner-local streams.
 * Only indexed points contribute. V1 coordinates are multiples of 1/8 m;
 * a midpoint may introduce another binary digit. Refuse if a future
 * Float32 representation could move even one original coordinate. */
function localize(source: StockSource) {
  const { geometry, collision } = source.stock;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const mesh of [geometry, collision])
    for (const index of mesh.indices)
      for (const k of [0, 1, 2] as const) {
        const v = Number(mesh.positions[index * 3 + k]);
        if (!Number.isFinite(v)) throw RangeError("Missing road stock point");
        min[k] = Math.min(min[k], v);
        max[k] = Math.max(max[k], v);
      }
  const position: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  for (const { positions } of [geometry, collision])
    for (let i = 0; i < positions.length; i++) {
      const shift = Number(position[i % 3]);
      const v = Number(positions[i]);
      positions[i] = v - shift;
      if (Number(positions[i]) + shift !== v) throw RangeError("Inexact road stock translation");
    }
  const pose: LocalPose = { position, rotation: zero.rotation };
  const bounds: AssetBounds = { min: relative(min, position), max: relative(max, position) };
  return { geometry, collision, pose, bounds };
}

/** @param source - Original stock type and named semantics.
 * @param shift - New local origin relative to the surveyed road frame.
 * @returns Existing mechanical ports in their true local frames, never a
 * structural load rating inferred from the geometric bearing. A deck's travel
 * network remains part of the original graph; draw slots are not lane exits. */
function labels(
  source: StockSource,
  shift: Vec3,
): Pick<AssetConstruction, "parts" | "slots" | "attachments"> {
  if (source.kind === "bearing") {
    const { parts, slots, attachments } = source.stock;
    return {
      parts,
      slots,
      attachments: attachments.map((p) => ({
        ...p,
        pose: { ...p.pose, position: relative(p.pose.position, shift) },
      })),
    };
  }
  const core = local("road-structure"),
    top = local("pavement");
  return {
    parts: [
      { id: core, type: type(source.kind), pose: zero },
      { id: top, type: symbol("Pavement"), parent: core, pose: zero },
    ],
    slots: [
      {
        id: core,
        part: core,
        substance: symbol("Concrete"),
        appearance: symbol("cast"),
        optical: { kind: "opaque" },
      },
      {
        id: top,
        part: top,
        substance: symbol("Asphalt"),
        appearance: symbol("paving"),
        optical: { kind: "opaque" },
      },
    ],
    attachments: [],
  };
}

/** @param choice - Root digest pinned by the recovering host.
 * @param member - Original SDK binding, not the current floating display pose.
 * @param construction - SDK construction. Exclude its optional rider from the
 * digest: the rider itself contains the expected digest and must never sign itself.
 * @param mesh - Fresh seal of precisely {geometry, collision} in OWNER space.
 * @returns The exact version-one commitment. This is not issuance: compare it
 * to the independent World recipe before applying the pose or cooking a shape. */
export function roadStockDigest(
  choice: string,
  member: Pick<RoadStockMember, "owner" | "frame" | "kind" | "provider" | "outputType" | "pose">,
  construction: AssetConstruction & { readonly roadStock?: RoadStockRecipe },
  mesh: Awaited<ReturnType<typeof sealMeshLayer>>,
) {
  const { owner, frame, kind, provider, outputType, pose } = member;
  const { roadStock, ...asset } = construction;
  if (
    roadStock &&
    (roadStock.member !== owner || roadStock.kind !== kind || roadStock.choice !== choice)
  )
    throw RangeError("Foreign stock receipt");
  const binding = { owner, frame, kind, provider, outputType, pose };
  const version = kind === "bearing" ? roadBearingVersion : planarRoadDeckVersion;
  return canonicalHash({ choice, version, binding, asset, mesh });
}

/** @param source - One previously matched original owner.
 * @param choice - Host-retained commitment shared by the whole set.
 * @returns SDK-compatible local construction plus the single verified
 * materialization. Do not advertise unexamined tiers or duplicate their buffers. */
async function project(source: StockSource, choice: string): Promise<RoadStockMember> {
  const { owner, kind, stock } = source;
  const { frame } = stock;
  const { geometry, collision, pose, bounds } = localize(source);
  const { parts, slots, attachments } = labels(source, pose.position);
  const root = parts.find((p) => p.parent === undefined);
  if (!root) throw Error("Missing road stock root");
  const mesh = await sealMeshLayer({ geometry, collision });
  const digest = await canonicalHash(mesh.collision);
  const asset: AssetConstruction = {
    schemaVersion: 1,
    bounds,
    accuracy: "exact",
    parts,
    slots,
    attachments,
    supports: [],
    body: { kind: "static" },
    colliders: [
      {
        id: local("solid"),
        part: root.id,
        pose: zero,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    fracture: { kind: "none", reason: symbol("staticSurvey") },
    lods: [
      {
        level: 0,
        deviation: 0,
        maxTriangles: geometry.indices.length / 3,
        maxBytes:
          geometry.positions.byteLength + geometry.normals.byteLength + geometry.indices.byteLength,
        exactParts: parts.map((p) => p.id),
        ports: attachments.map((p) => p.id),
      },
    ],
  };
  const binding = { owner, frame, kind, provider: provider(kind), outputType: type(kind), pose };
  const partDigest = await roadStockDigest(choice, binding, asset, mesh);
  const roadStock: RoadStockRecipe = { version: 1, choice, kind, member: owner, partDigest };
  // Only the actual transferable buffers remain mutable. The caller seals
  // construction with its own catalog, dependency and package pins.
  return {
    ...freezeData({ ...binding, bounds, construction: { ...asset, roadStock } }),
    geometry,
    collision,
  };
}

/** @param choice - Already grounded, measured district (fresh or recovered).
 * @param scope - Original trusted intent and immutable survey digests.
 * @param expectedChoice - Independent root pin, never taken from a candidate.
 * @param signal - Cancellation of the owning host operation.
 * @returns Sorted owners or no inventory on mismatch. Does not certify the
 * input survey, issue grants, write World events or authorize native activity.
 * At most twelve lanes, four junctions and sixty-four measured supports. */
export async function projectRoadStock(
  choice: Grounded,
  scope: RoadChoiceScope,
  expectedChoice: string,
  signal?: AbortSignal,
): Promise<readonly RoadStockMember[] | undefined> {
  signal?.throwIfAborted();
  if (!/^[0-9a-f]{64}$/u.test(expectedChoice)) return;
  try {
    // Both detached snapshots precede the first yield. In particular we never
    // look back into the original proposal after the asynchronous hash check.
    const sources = roadSources(choice);
    if (!sources) return;
    const proof = await captureRoadChoice(choice, scope);
    signal?.throwIfAborted();
    if (proof?.digest !== expectedChoice) return;
    const members = await Promise.all(sources.map((source) => project(source, expectedChoice)));
    signal?.throwIfAborted();
    return members;
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof RangeError || error instanceof ContractFault || error instanceof TypeError)
      return;
    throw error;
  }
}
