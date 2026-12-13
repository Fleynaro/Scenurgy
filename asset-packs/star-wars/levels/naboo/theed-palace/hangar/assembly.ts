import { assetRecipeLimits, composePoses, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  ColliderRecipe,
  GalleryMesh,
  GeometryBatch,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../../../../spacecraft/ships/cruiser/identity";
import {
  nabooN1Construction,
  decodeNabooN1Parameters,
  N1_HANGAR_FINISH,
} from "../../../../spacecraft/ships/naboo-n1-starfighter";
import {
  royalConstruction,
  decodeRoyalParameters,
} from "../../../../spacecraft/ships/naboo-royal-starship";
import type { ModuleKind, HangarControls } from "./controls";
import type { HangarPlan } from "./plan";
import { materialKinds, typeOf } from "./identity";
import type { Paint } from "./surface";

const local = (s: string) => parseLocalId(s, "");
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const root = local("hangar");
/** Residency of a composite, not a larger limit for any one saved provider. */
export const hangarBudget = { maxRecords: 32768, maxBytes: 32 * 1024 * 1024, maxTriangles: 350000 };
type Extent = { min: [number, number, number]; max: [number, number, number] };
const empty = (): Extent => ({
  min: [Infinity, Infinity, Infinity],
  max: [-Infinity, -Infinity, -Infinity],
});
/** @param target - Mutable bounds. @param x - Typed vertex buffer. @param i -
 * XYZ offset. One linear scan measures both occupancy and semantic centres. */
function include(target: Extent, x: Float32Array, i: number) {
  for (const k of [0, 1, 2] as const) {
    const v = x[i + k] ?? NaN;
    target.min[k] = Math.min(target.min[k], v);
    target.max[k] = Math.max(target.max[k], v);
  }
}
/** @param kind - Root role. @param shell - Unclipped architecture only.
 * @param bodies - Actual installed children. @param connections - Placed ports.
 * @param contact - Structural triangles. @param c - Admitted controls.
 * @param plan - Optional assembly placements. @param passage - Separate
 * corridor metadata. @returns SDK resident contract before section clipping. */
export async function describe(
  kind: ModuleKind,
  shell: readonly GalleryMesh[],
  bodies: readonly GalleryMesh[],
  connections: readonly AttachmentPort[],
  contact: Float32Array<ArrayBuffer>,
  c: HangarControls,
  plan?: HangarPlan,
  passage?: AssetConstruction,
): Promise<AssetConstruction> {
  const bounds = empty(),
    extents = new Map<string, Extent>(),
    slots = new Map<string, SurfaceSlot>();
  const parts: AssetPart[] = [{ id: root, type: starKey("theed-module-" + kind), pose: origin }];
  const attachments = [...connections];
  const hash = await crypto.subtle.digest("SHA-256", contact);
  const digest = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
  const colliders: ColliderRecipe[] = [
    {
      id: local("hangar.contact"),
      part: root,
      response: "solid",
      pose: origin,
      shape: { kind: "mesh", digest },
    },
  ];
  for (const m of bodies)
    for (let i = 0; i < m.positions.length; i += 3) include(bounds, m.positions, i);
  for (const m of shell) {
    const pigment = m.material.slice("star-wars:theed-".length) as Paint;
    if (!Object.hasOwn(materialKinds, pigment)) throw new RangeError("Missing Theed finish");
    const substance = materialKinds[pigment];
    for (const s of m.surfaces ?? []) {
      const extent = extents.get(s.part) ?? empty();
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++)
        include(extent, m.positions, 3 * (m.indices[i] ?? NaN));
      extents.set(s.part, extent);
      slots.set(s.slot, {
        id: s.slot,
        part: local(s.part),
        appearance: parseSymbol(m.material, ""),
        substance: starKey(
          substance === "alloy" || substance === "lens" ? substance : "theed-" + substance,
        ),
        optical: { kind: "opaque" },
      });
    }
  }
  // Real subcomponents (e.g. tread grips) are relative to the closest
  // physical ancestor, not to a draw batch. A role with several material
  // boundaries is centred over all ranges, not just its first triangle.
  const centres = new Map<string, Vec3>([[root, origin.position]]);
  for (const [id, b] of extents)
    centres.set(id, [
      (b.min[0] + b.max[0]) / 2,
      (b.min[1] + b.max[1]) / 2,
      (b.min[2] + b.max[2]) / 2,
    ]);
  for (const [name, p] of centres) {
    if (name === root) continue;
    const path = name.split(".");
    path.pop();
    while (path.length > 1 && !centres.has(path.join("."))) path.pop();
    const parent = local(path.join(".")),
      a = centres.get(parent) ?? origin.position;
    parts.push({
      id: local(name),
      parent,
      type: typeOf(name),
      pose: { rotation: origin.rotation, position: [p[0] - a[0], p[1] - a[1], p[2] - a[2]] },
    });
  }
  // Child construction is authoritative. Apply placement once at each root;
  // sockets already solved in assembly coordinates must not be translated twice.
  const add = (child: AssetConstruction, prefix: string, pose: LocalPose) => {
    const id = (s: string) => local(prefix + "." + s);
    for (const p of child.parts)
      parts.push(
        p.parent
          ? { ...p, id: id(p.id), parent: id(p.parent) }
          : { ...p, id: id(p.id), parent: root, pose: composePoses(pose, p.pose) },
      );
    for (const s of child.slots) slots.set(id(s.id), { ...s, id: id(s.id), part: id(s.part) });
    for (const p of child.colliders) colliders.push({ ...p, id: id(p.id), part: id(p.part) });
  };
  if (plan?.c.royal) add(royalConstruction(decodeRoyalParameters({})), "royal", origin);
  if (plan?.fighters.length) {
    const child = nabooN1Construction(decodeNabooN1Parameters(c.bronze ? N1_HANGAR_FINISH : {}));
    for (const f of plan.fighters)
      add(child, f.id, {
        position: f.at,
        rotation: [0, Math.sin(f.yaw / 2), 0, Math.cos(f.yaw / 2)],
      });
  }
  if (passage) {
    parts.push(...passage.parts);
    for (const s of passage.slots) slots.set(s.id, s);
    attachments.push(...passage.attachments);
  }
  const ports = attachments.map((p) => p.id);
  const actual = new Set(bodies.flatMap((m) => m.surfaces?.map((s) => local(s.part)) ?? []));
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds,
    body: { kind: "static" },
    parts,
    slots: [...slots.values()],
    colliders,
    attachments,
    supports: [],
    fracture: { kind: "none", reason: starKey("theed-fixed") },
    lods: [0, 0.4, 1.5].map((deviation, level) => ({
      level,
      deviation,
      ports,
      maxBytes: hangarBudget.maxBytes,
      maxTriangles: hangarBudget.maxTriangles,
      exactParts: level === c.lod ? [...actual] : [],
    })),
  };
}
/** @param construction - Current resident description. @param meshes -
 * Matching intact draws. @param c - Inputs. @returns Independent SDK
 * verification, including indexed surface coverage, normals and real costs.
 * The composite is not a persisted asset pin: hash for audit only, not on
 * every slider drag in the Models inspector. */
export async function verifyTheedConstruction(
  construction: AssetConstruction,
  meshes: readonly GalleryMesh[],
  c: HangarControls,
) {
  const geometry = meshes.map((m, i): GeometryBatch => {
    if (!m.surfaces || !m.normals) throw new RangeError("Unsigned Theed geometry");
    return {
      id: local("mesh." + String(i)),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      ...(m.colors ? { colors: m.colors } : {}),
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:theed.resident/v1"]);
  const data = {
    provider: starKey("theed-resident"),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: await canonicalHash(c),
    recipeVersion: 1,
    construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxArrayItems: hangarBudget.maxRecords,
    maxNodes: hangarBudget.maxRecords * 24,
    maxBytes: hangarBudget.maxRecords * 384,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, geometry, level: c.lod },
    hangarBudget,
  );
}
