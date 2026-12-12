import {
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type AssetConstruction,
  type GeometryBatch,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  freezeData,
  parseLocalId,
  parseSymbol,
  type Vec3,
} from "@scenurgy/contracts";
import { sealMeshLayer, sealNumericMeshBuffer } from "@scenurgy/generation";
import { obstructs } from "@scenurgy/generation/routes/mesh";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import type { BearingContributor, RoadBearingSurvey } from "../bearing";
import { extractBearingSource } from "../bearing-source";
import { literalFaces, literalScale } from "../literal-faces";
import { buildLiteralRoadTransition, verifyLiteralRoadTransition } from "../literal-transition";
import { buildPlanarRoadDeck } from "../planar-deck";
import { verifyRoadBed } from "../road-bed";
import { frame, ids, literalRoadMembers, type LiteralRoadSelection } from "./catalog";

const axes = [0, 1, 2] as const;
const streams = ["geometry", "collision"] as const;
const pos: LocalPose = freezeData({ position: [0, 0, 0], rotation: [0, 0, 0, 1] });
const part = parseLocalId("road", "");
const surface = parseLocalId("surface", "");
const symbols = {
  stone: parseSymbol("roadjoin:paving", ""),
  appearance: parseSymbol("roadjoin:finish", ""),
  immutable: parseSymbol("roadjoin:survey-stock", ""),
};

/** Verified local observations from independent retained render/native readers.
 * No authorization is gained from geometry, and missing foreign coverage is not vacant. */
export interface LiteralRoadObservation {
  readonly fromM: Vec3;
  readonly toMm: Vec3;
  readonly landingEndMm: Vec3;
  readonly widthMm: number;
  readonly landingThicknessMm: number;
  readonly headroomMm: number;
  readonly bedM: number;
  readonly pavement: BearingContributor;
  readonly soil: RoadBearingSurvey["foundation"];
  readonly obstacles?: readonly BearingContributor[];
}

export interface LiteralRoadRecord extends LiteralRoadSelection {
  readonly version: 1;
  readonly sourceRecipe: string;
  /** Actual complete indexed input/output evidence; no geometry or raw rim is serialized. */
  readonly witness: string;
}

/** @param owner - Bounded attributed input. @returns Both original indexed stream seals. */
async function inputSeal(owner: BearingContributor) {
  const sealed = await Promise.all(
    streams.map(async (stream) => {
      const mesh = owner[stream];
      return Promise.all([
        sealNumericMeshBuffer(mesh.positions),
        sealNumericMeshBuffer(mesh.indices),
      ]);
    }),
  );
  return { id: owner.id, frame: owner.frame, streams: sealed };
}

/** @param stock - Exact compact connector/landing source. @returns Independent render
 * face normals with the same winding and exact Float32 vertex values. */
function render(stock: RouteMesh): GeometryBatch {
  const positions = new Float32Array(stock.indices.length * 3);
  const normals = new Float32Array(positions.length);
  const indices = new Uint16Array(stock.indices.length);
  for (let v = 0; v < indices.length; v++) {
    const base = Number(stock.indices[v]) * 3;
    indices[v] = v;
    positions.set(stock.positions.subarray(base, base + 3), v * 3);
  }
  for (let i = 0; i < positions.length; i += 9) {
    const a: Vec3 = [Number(positions[i]), Number(positions[i + 1]), Number(positions[i + 2])];
    const b = axes.map((k) => Number(positions[i + 3 + k]) - a[k]);
    const c = axes.map((k) => Number(positions[i + 6 + k]) - a[k]);
    const n = [
      Number(b[1]) * Number(c[2]) - Number(b[2]) * Number(c[1]),
      Number(b[2]) * Number(c[0]) - Number(b[0]) * Number(c[2]),
      Number(b[0]) * Number(c[1]) - Number(b[1]) * Number(c[0]),
    ];
    const length = Math.hypot(...n);
    if (!(length > 0)) throw RangeError("Degenerate road face");
    const normal = n.map((axis) => axis / length);
    for (let v = 0; v < 3; v++) normals.set(normal, i + 3 * v);
  }
  return {
    id: part,
    positions,
    normals,
    indices,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
    surfaces: [{ slot: surface, firstIndex: 0, indexCount: indices.length }],
  };
}

type Role = keyof typeof ids & ("wedge" | "landing");
type ProofStock = { readonly geometry: GeometryBatch; readonly collision: RouteMesh };
/** @param stock - Exact indexed face streams. @returns Finite owner-space bounding box. */
function bounds(stock: ProofStock) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const mesh of [stock.geometry, stock.collision])
    for (const v of mesh.indices)
      for (const k of axes) {
        const n = mesh.positions[3 * v + k];
        if (n === undefined || !Number.isFinite(n) || Math.abs(n) > 64)
          throw RangeError("Road stock exceeds its fixed scoped authority");
        min[k] = Math.min(min[k], n);
        max[k] = Math.max(max[k], n);
      }
  return { min, max };
}

/** @param current - Original World lock. @param intent - Exact command hash.
 * @param pin - Exact provider package digest. @param role - Output owner role.
 * @param output - Verified exact measured construction. @param record - Compact dependency proof.
 * @returns Real indexed SDK asset and its complete sealed ordinary World binding. */
async function binding(
  current: WorldHead,
  intent: string,
  pin: string,
  role: Role,
  output: ProofStock,
  record: LiteralRoadRecord,
) {
  const { provider, type } = ids[role];
  const mesh = await sealMeshLayer(output);
  const construction: AssetConstruction & { readonly roadJoin: LiteralRoadRecord } = {
    schemaVersion: 1,
    bounds: bounds(output),
    accuracy: "exact",
    parts: [{ id: part, type, pose: pos }],
    slots: [
      {
        id: surface,
        part,
        substance: symbols.stone,
        appearance: symbols.appearance,
        optical: { kind: "opaque" },
      },
    ],
    attachments: [],
    supports: [],
    body: { kind: "static" },
    colliders: [
      {
        id: part,
        part,
        pose: pos,
        response: "solid",
        shape: { kind: "mesh", digest: await canonicalHash(mesh.collision) },
      },
    ],
    fracture: { kind: "none", reason: symbols.immutable },
    lods: [
      {
        level: 0,
        deviation: 0,
        maxTriangles: 12,
        maxBytes:
          output.geometry.positions.byteLength +
          output.geometry.normals.byteLength +
          output.geometry.indices.byteLength,
        exactParts: [part],
        ports: [],
      },
    ],
    roadJoin: record,
  };
  const recipe = await sealAssetRecipe({
    provider,
    outputType: type,
    catalog: current.catalog,
    packageDigest: pin,
    dependencyFingerprint: intent,
    recipeVersion: 1,
    construction,
  });
  const asset: AssetBinding = {
    schemaVersion: 1,
    owner: literalRoadMembers(intent)[role],
    frame,
    pose: pos,
    recipe,
  };
  validateBuiltAsset(validatePreparedAsset(recipe), {
    schemaVersion: 1,
    recipe: recipe.digest,
    level: 0,
    geometry: [output.geometry],
  });
  return { asset, mesh: output };
}

/** @param survey - Independent physical observations. @param landing - Actual emitted landing.
 * @returns Verified free landing body/air or false on possible overlap. The old non-lattice
 * pavement is not passed through the 125 mm stock validator or filtered out by metadata. */
function clearLanding(survey: LiteralRoadObservation, landing: ProofStock): boolean {
  if (!survey.obstacles) return false;
  const domain = bounds(landing);
  const [x, y, z] = domain.min,
    [a, b, c] = domain.max;
  const area = {
    x0: x * literalScale,
    x1: a * literalScale,
    z0: z * literalScale,
    z1: c * literalScale,
  };
  const space = {
    min: [area.x0, y * literalScale, area.z0],
    max: [area.x1, (b + survey.headroomMm / 1000) * literalScale, area.z1],
    omitUpperX: false,
  } as const;
  let remaining = 16384;
  for (const stream of streams) {
    const paving = literalFaces(survey.pavement[stream], area, remaining);
    if (typeof paving === "string") return false;
    remaining -= paving.examined;
    // Ignore empty forecourts, not actual triangles inside the approach at any elevation.
    if (
      paving.faces.some((face) =>
        obstructs(face, {
          ...space,
          min: [area.x0, -257 * literalScale, area.z0],
          max: [area.x1, 257 * literalScale, area.z1],
        }),
      )
    )
      return false;
    for (const owner of survey.obstacles) {
      const actual = literalFaces(owner[stream], area, remaining);
      if (typeof actual === "string") return false;
      remaining -= actual.examined;
      if (
        axes.every(
          (k) =>
            actual.minM[k] < space.max[k] / literalScale &&
            actual.maxM[k] > space.min[k] / literalScale,
        )
      )
        return false;
    }
  }
  return true;
}

/** @param head - Exact reader World. @param intent - Original admitted hash.
 * @param pin - Exact installed package. @param choice - Authorized free-end selection.
 * @param sourceRecipe - Unchanged original terrain construction stamp.
 * @param survey - Newly issued independent observations. @param signal - Read lifetime.
 * @returns Both measured owners together or no proof. Standalone storage is not publication. */
export async function measureLiteralGroup(
  head: WorldHead,
  intent: string,
  pin: string,
  choice: LiteralRoadSelection,
  sourceRecipe: string,
  survey: LiteralRoadObservation,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (
    survey.pavement.id !== choice.source ||
    survey.soil.id !== choice.source ||
    !survey.obstacles ||
    survey.obstacles.length > 8 ||
    survey.toMm[1] !== survey.landingEndMm[1]
  )
    return;
  const members = literalRoadMembers(intent);
  const level = {
    fromMm: [...survey.toMm] as Vec3,
    toMm: [...survey.landingEndMm] as Vec3,
    frame,
    widthMm: survey.widthMm,
    thicknessMm: survey.landingThicknessMm,
  };
  const prepared = buildPlanarRoadDeck(level);
  const landing = {
    id: members.landing,
    ...prepared,
    geometry: render(prepared.geometry),
  };
  // The terrain carrier can be wider than this verifier's lattice domain. Copy whole
  // local source faces, not cooked heights, before independently measuring both streams.
  const bed = extractBearingSource({ ...level, foundationId: survey.soil.id }, survey.soil);
  if (
    bed.kind !== "Patch" ||
    verifyRoadBed(
      { ...level, road: landing.id, bed: survey.soil.id },
      landing,
      bed.foundation,
      signal,
    ).kind !== "Verified"
  )
    return;
  const request = {
    frame,
    owner: members.wedge,
    fromM: [...survey.fromM] as Vec3,
    toMm: level.fromMm,
    widthMm: survey.widthMm,
    gradePermille: choice.gradePermille,
    headroomMm: survey.headroomMm,
    bedM: survey.bedM,
  };
  const measured = {
    from: survey.pavement,
    to: landing,
    foundation: survey.soil,
    obstacles: survey.obstacles,
  };
  const wedge = buildLiteralRoadTransition(request, measured, signal);
  if (wedge.kind !== "Verified") return;
  const actual = {
    wedge: { ...wedge.stock, geometry: render(wedge.stock.geometry) },
    landing,
  };
  if (
    verifyLiteralRoadTransition(request, measured, actual.wedge, signal).kind !== "Verified" ||
    !clearLanding(survey, actual.landing)
  )
    return;
  const original = await Promise.all(
    [survey.pavement, survey.soil, ...survey.obstacles].map(inputSeal),
  );
  const output = await Promise.all([sealMeshLayer(actual.wedge), sealMeshLayer(actual.landing)]);
  signal.throwIfAborted();
  const record: LiteralRoadRecord = {
    version: 1,
    source: choice.source,
    aperture: choice.aperture,
    gradePermille: choice.gradePermille,
    sourceRecipe,
    witness: await canonicalHash({
      epoch: "roadjoin/v1",
      request,
      level,
      sourceRecipe,
      original,
      output,
    }),
  };
  const released = await Promise.all([
    binding(head, intent, pin, "wedge", actual.wedge, record),
    binding(head, intent, pin, "landing", actual.landing, record),
  ]);
  signal.throwIfAborted();
  return released;
}
