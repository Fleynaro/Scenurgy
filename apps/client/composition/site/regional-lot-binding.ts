import {
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type AssetConstruction,
  type AssetPart,
  type GeometryBatch,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { ContractFault, canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { maxNumericMeshEvidenceItems, sealNumericMeshBuffer } from "@scenurgy/generation";
import { siteRangeBehavior } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import { measuredChoiceHoldSitePack } from "../settlement-hold";
import { nativeIndexedDraw } from "../transport/native-connect-stock";
import { raisedPavementSide } from "./regional-grade";
import { raisedLotEdition } from "./regional-lot-bearing";
import type { retainedRegionalPairEdition } from "./regional-pair-profile";
import type { measureRegionalLot } from "./regional-lot-stock";

export const regionalLotEdition = "site:exact-held-lot/v1";
export const regionalLotMate = parseSymbol("regionparcel:DryParcelSide", "");
export const servedParcel = parseSymbol("regionparcel:ServedPlot", "");
export const houseRole = parseLocalId("premises", "");
export type MeasuredLot = Extract<
  Awaited<ReturnType<typeof measureRegionalLot>>,
  { kind: "Measured" }
>;

const core = parseLocalId("premises", "");
const link = parseLocalId("threshold-link", "");
const terrace = parseLocalId("retaining-foundation", "");
const entrance = parseLocalId("from-road", "");
const unknownTransmission = parseSymbol("site:unmeasuredTransmission", "");
const identity = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
const q = Math.SQRT1_2;
const orientations = [
  [0, 0, 0, 1],
  [0, q, 0, q],
  [0, 1, 0, 0],
  [0, -q, 0, q],
] as const;

type NativeLotShape = Pick<
  MeasuredLot,
  "bounds" | "from" | "item" | "near" | "far" | "row" | "retaining"
>;
type NativeVector = Parameters<typeof sealNumericMeshBuffer>[0];
const maxColliderBands = 4;

/** Hash ordered indexed buffers in small native bands only for the opted-in
 * edition. Never split the physics topology itself. The original short
 * vector evidence and archived collider digests remain byte-for-byte equal.
 * @param vector - Original validated native positions or indices.
 * @param banding - Whether this exact catalog declared the newer reader.
 * @returns A finite canonical witness or no value for unsupported input. */
async function sealColliderVector(vector: NativeVector, banding: boolean) {
  const n = maxNumericMeshEvidenceItems;
  if (!(vector.buffer instanceof ArrayBuffer) || !vector.length) return undefined;
  if (vector.length <= n) return sealNumericMeshBuffer(vector);
  if (!banding || vector.length > maxColliderBands * n) return undefined;
  const ordered = [];
  for (let offset = 0; offset < vector.length; offset += n)
    ordered.push(await sealNumericMeshBuffer(vector.subarray(offset, offset + n)));
  return { edition: "site:collider-bands/v1", items: vector.length, ordered };
}

/** Prepare one attributed shell and independent native collider pair without
 * pretending a detached stock preview has a committed road or parcel owner.
 * Both the preliminary and World paths validate this same common SDK shape.
 * @param kit - Measured installation. @param check - Indexed dry lot geometry.
 * @returns Verified SDK inputs bounded by existing renderer and collider caps. */
async function prepareShape(kit: SiteInstallation, check: NativeLotShape) {
  const { row, near, far, bounds, item, retaining } = check;
  const packageName = row.provider.split(":")[0];
  const pin = packageName && kit.metadata.packPin(packageName);
  if (!pin) return undefined;
  const outputType = parseSymbol(row.type, "");
  const memberships = new Map<string, { part: AssetPart; slot: SurfaceSlot }>();
  const label = (material: string, part: string) => material + "/" + part;
  const names = new Set<string>();
  for (const { geometry } of [near, far])
    for (const batch of geometry.batches)
      for (const run of batch.parts) names.add(label(batch.material, run.part));
  const keys = new Map(
    [...names].sort().map((key, i) => [key, parseLocalId("face-" + i.toString(36), "")]),
  );
  const prepared = [near, far].map(({ geometry, join }) => {
    const exactParts = new Set([link]);
    const draws: GeometryBatch[] = geometry.batches.map((batch) => {
      const material = parseSymbol("site:" + batch.material, "");
      const surfaces = batch.parts.map((run) => {
        const key = label(batch.material, run.part),
          id = keys.get(key);
        if (!id || run.owner !== item.id) throw new RangeError("Foreign placed stock part");
        exactParts.add(id);
        const { opaque } = siteRangeBehavior(batch, run);
        const old = memberships.get(key);
        if (old && (old.slot.optical.kind === "opaque") !== opaque)
          throw new RangeError("Changed optical role in placed stock");
        if (!old)
          memberships.set(key, {
            part: { id, parent: core, type: outputType, pose: identity },
            slot: {
              id,
              part: id,
              substance: material,
              appearance: material,
              optical: opaque
                ? { kind: "opaque" }
                : { kind: "ignored", reason: unknownTransmission },
            },
          });
        return { slot: id, firstIndex: 3 * run.firstFace, indexCount: 3 * run.faceCount };
      });
      return {
        id: parseLocalId(batch.material, ""),
        positions: batch.positions,
        normals: batch.normals,
        colors: batch.colors,
        indices: batch.indices,
        mapping: { kind: "triplanar", metresPerUnit: 1 },
        surfaces,
      };
    });
    draws.push(nativeIndexedDraw(link, join.geometry));
    if (retaining) {
      exactParts.add(terrace);
      draws.push(nativeIndexedDraw(terrace, retaining.plate.geometry));
    }
    return { exactParts: [...exactParts].sort(), draws };
  });
  const { max, min } = bounds;
  const buildingSpan = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const parts = [...memberships.values()].map((v) => v.part);
  const slots = [...memberships.values()].map((v) => v.slot);
  const stone = parseSymbol("site:stone", "");
  const physical = [
    { id: core, mesh: near.contact },
    { id: link, mesh: near.join.collision },
    ...(retaining ? [{ id: terrace, mesh: retaining.plate.collision }] : []),
  ];
  const allowBands =
    kit.metadata
      .packPin(measuredChoiceHoldSitePack.namespace)
      ?.version.startsWith(measuredChoiceHoldSitePack.version + "-") === true;
  let scratchBytes = 0;
  const colliders = [];
  for (const { id, mesh } of physical) {
    // A single canonical band is copied and hashed at a time. Reserve this
    // bounded scratch separately from the already accounted native buffers.
    const budget = (v: NativeVector) =>
      Math.min(v.length, maxNumericMeshEvidenceItems) * v.BYTES_PER_ELEMENT;
    scratchBytes = Math.max(scratchBytes, budget(mesh.positions), budget(mesh.indices));
    const positions = await sealColliderVector(mesh.positions, allowBands);
    const indices = await sealColliderVector(mesh.indices, allowBands);
    if (!positions || !indices) return undefined;
    colliders.push({
      id,
      part: id,
      pose: identity,
      response: "solid" as const,
      shape: { kind: "mesh" as const, digest: await canonicalHash([positions, indices]) },
    });
  }
  const coreShape: AssetConstruction = {
    schemaVersion: 1,
    bounds,
    accuracy: "exact",
    parts: [
      { id: core, type: outputType, pose: identity },
      { id: link, type: outputType, parent: core, pose: identity },
      ...(retaining ? [{ id: terrace, type: outputType, parent: core, pose: identity }] : []),
      ...parts,
    ],
    slots: [
      { id: link, part: link, substance: stone, appearance: stone, optical: { kind: "opaque" } },
      ...(retaining
        ? [
            {
              id: terrace,
              part: terrace,
              substance: stone,
              appearance: stone,
              optical: { kind: "opaque" as const },
            },
          ]
        : []),
      ...slots,
    ],
    attachments: [
      {
        id: entrance,
        part: link,
        contract: retaining ? raisedPavementSide : regionalLotMate,
        version: 1,
        required: true,
        tolerance: 0.001,
        pose: { ...identity, position: check.from },
      },
    ],
    supports: [],
    body: { kind: "static" },
    colliders,
    fracture: { kind: "none", reason: parseSymbol("site:immobile", "") },
    lods: prepared.map(({ draws, exactParts }, level) => ({
      level,
      deviation: level === 0 ? 0 : buildingSpan,
      exactParts,
      ports: [entrance],
      maxTriangles: draws.reduce((n, d) => n + d.indices.length / 3, 0),
      maxBytes: draws.reduce(
        (n, d) =>
          n +
          d.positions.byteLength +
          d.normals.byteLength +
          d.indices.byteLength +
          (d.colors?.byteLength ?? 0),
        0,
      ),
    })),
  };
  const features = Object.fromEntries([...keys].map(([key, id]) => [id, key]));
  return { pin, outputType, coreShape, features, physical, prepared, scratchBytes };
}

type LotShape = NonNullable<Awaited<ReturnType<typeof prepareShape>>>;

/** @param catalog - Current exact metadata digest. @param intent - detached or admitted identity.
 * @param provider - Allocated installed stock address. @param shape - Checked indexed shape.
 * @param construction - Shape alone, or same shape plus real retained dependencies.
 * @returns SDK recipe only after both indexed optical tiers independently validate. */
async function validateShape(
  catalog: WorldHead["catalog"],
  intent: string,
  provider: string,
  { outputType, pin, prepared }: LotShape,
  construction: AssetConstruction,
) {
  const recipe = await sealAssetRecipe({
    provider: parseSymbol(provider, ""),
    outputType,
    catalog,
    packageDigest: pin.digest,
    dependencyFingerprint: intent,
    recipeVersion: 1,
    construction,
  });
  const checked = validatePreparedAsset(recipe);
  for (const [level, { draws }] of prepared.entries())
    validateBuiltAsset(checked, {
      schemaVersion: 1,
      recipe: recipe.digest,
      level,
      geometry: draws,
    });
  return recipe;
}

/** @param kit - Exact build and receipt pin. @param check - Physically measured stock.
 * @param candidate - Seed-scoped trial digest used solely for dry SDK readback.
 * @returns Checked digest and scratch, but no World asset binding or authorization. */
export async function certifyRegionalLotShape(
  kit: SiteInstallation,
  check: NativeLotShape,
  candidate: string,
) {
  try {
    const shape = await prepareShape(kit, check);
    if (!shape) return undefined;
    const recipe = await validateShape(
      kit.metadata.lock,
      candidate,
      check.row.provider,
      shape,
      shape.coreShape,
    );
    return { digest: recipe.digest, scratchBytes: shape.scratchBytes };
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return undefined;
    throw error;
  }
}

/** Author the already measured exact SDK shape with real retained World
 * road, port and hold identities. A provisional SDK shape cannot bind itself.
 * @param head - Exact prior World. @param kit - Producing installation.
 * @param check - Measured and captured held premises. @param intent - Admitted command digest. */
export async function bindMeasuredRegionalLot(
  head: WorldHead,
  kit: SiteInstallation,
  check: MeasuredLot,
  intent: string,
  joint?: typeof retainedRegionalPairEdition,
) {
  const { row, lot, originMm, turn, road, old, port, seal } = check;
  try {
    const shape = await prepareShape(kit, check);
    if (!shape) return undefined;
    const construction = {
      ...shape.coreShape,
      regionalLot: {
        edition: joint ?? (check.retaining ? raisedLotEdition : regionalLotEdition),
        ...(check.retaining && { retaining: check.retaining.limits }),
        road: road.owner,
        routeRecipe: road.recipe.digest,
        hold: old.obligation,
        port: port.digest,
        seal,
        features: shape.features,
      },
    };
    const recipe = await validateShape(head.catalog, intent, row.provider, shape, construction);
    const asset: AssetBinding = {
      schemaVersion: 1,
      frame: road.frame,
      owner: lot,
      pose: { position: [originMm[0] / 1000, 0, originMm[1] / 1000], rotation: orientations[turn] },
      recipe,
    };
    return {
      asset,
      geometry: shape.prepared.map(({ draws }) => draws),
      contacts: shape.physical,
      scratchBytes: shape.scratchBytes,
    };
  } catch (error) {
    if (error instanceof ContractFault || error instanceof RangeError) return undefined;
    throw error;
  }
}
