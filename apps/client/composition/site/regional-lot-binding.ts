import {
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
  type AssetConstruction,
  type AssetPart,
  type GeometryBatch,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import { siteRangeBehavior } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import { nativeIndexedDraw } from "../transport/native-connect-stock";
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

/**
 * Author an SDK construction from complete previously inspected stock,
 * independent actual native contact and the exact apron bridge. Historical
 * Site placement recipe metadata has no SDK contact or bounds; it cannot
 * be promoted by a cast. Preserve native material/part ranges and display
 * payloads at their original detail, and one exact contact mesh separately.
 */
export async function bindMeasuredRegionalLot(
  head: WorldHead,
  kit: SiteInstallation,
  check: MeasuredLot,
  intent: string,
) {
  const { row, near, far, lot, bounds, originMm, turn, road, old, port, seal, item } = check;
  const packageName = row.provider.split(":")[0];
  const pin = packageName && kit.metadata.packPin(packageName);
  if (!pin) return;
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
  ];
  const colliders = await Promise.all(
    physical.map(async ({ id, mesh }) => ({
      id,
      part: id,
      pose: identity,
      response: "solid" as const,
      shape: {
        kind: "mesh" as const,
        digest: await canonicalHash(
          await Promise.all([
            sealNumericMeshBuffer(mesh.positions),
            sealNumericMeshBuffer(mesh.indices),
          ]),
        ),
      },
    })),
  );
  const construction: AssetConstruction & {
    readonly regionalLot: {
      readonly edition: string;
      readonly road: typeof road.owner;
      readonly routeRecipe: string;
      readonly hold: typeof old.obligation;
      readonly port: string;
      readonly seal: string;
      readonly features: Readonly<Record<string, string>>;
    };
  } = {
    schemaVersion: 1,
    bounds,
    accuracy: "exact",
    parts: [
      { id: core, type: outputType, pose: identity },
      { id: link, type: outputType, parent: core, pose: identity },
      ...parts,
    ],
    slots: [
      { id: link, part: link, substance: stone, appearance: stone, optical: { kind: "opaque" } },
      ...slots,
    ],
    attachments: [
      {
        id: entrance,
        part: link,
        contract: regionalLotMate,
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
    regionalLot: {
      edition: regionalLotEdition,
      road: road.owner,
      routeRecipe: road.recipe.digest,
      hold: old.obligation,
      port: port.digest,
      seal,
      features: Object.fromEntries([...keys].map(([key, id]) => [id, key])),
    },
  };
  const recipe = await sealAssetRecipe({
    provider: parseSymbol(row.provider, ""),
    outputType,
    catalog: head.catalog,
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
  const asset: AssetBinding = {
    schemaVersion: 1,
    frame: road.frame,
    owner: lot,
    pose: { position: [originMm[0] / 1000, 0, originMm[1] / 1000], rotation: orientations[turn] },
    recipe,
  };
  return { asset, geometry: prepared.map(({ draws }) => draws), contacts: physical };
}
