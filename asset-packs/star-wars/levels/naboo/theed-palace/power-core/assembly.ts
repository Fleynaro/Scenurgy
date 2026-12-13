import { assetRecipeLimits, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  GeometryBatch,
  LocalPose,
  SupportPort,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { buildModule } from "@scenurgy/levels-pack";
import { canonicalHash } from "@scenurgy/contracts";
import type { HallPlan } from "./plan";
import type { HallDetail } from "./controls";
import type { decks } from "./decks";
import type { Paint } from "./surface";
import { hallType, key, localId, materials, roleOf } from "./identity";

const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const owner = localId("hall");
/** Aggregate residency limits, not an increase in the save system's SDK
 * envelope. A full assembly may include six separately authored deck tiers,
 * plus the shell, two desks and two Levels modules. */
export const hallBudget = { maxBytes: 32 * 1024 * 1024, maxTriangles: 390000, maxRecords: 65536 };

/** @param shell - Full shell including any temporarily hidden inspection bays.
 * @returns Addressed slots and part-local transforms. The centre of each first
 * emitted patch's actual bounds remains independent of the triangle order.
 * Batches use many slots, sometimes two finishes on one coherent part. */
function surfaces(shell: readonly GalleryMesh[]) {
  const parts = new Map<string, AssetPart>(),
    slots = new Map<string, SurfaceSlot>();
  for (const m of shell) {
    const paint = m.material.slice("star-wars:hall.".length) as Paint;
    if (!Object.hasOwn(materials, paint)) throw new RangeError("Unknown hall substance");
    for (const r of m.surfaces ?? []) {
      const id = localId(r.part);
      if (!parts.has(id)) {
        const min = [Infinity, Infinity, Infinity],
          max = [-Infinity, -Infinity, -Infinity];
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
          const start = (m.indices[i] ?? NaN) * 3;
          for (let j = 0; j < 3; j++) {
            const v = m.positions[start + j] ?? NaN;
            min[j] = Math.min(min[j] ?? Infinity, v);
            max[j] = Math.max(max[j] ?? -Infinity, v);
          }
        }
        const mid = (i: number) => ((min[i] ?? NaN) + (max[i] ?? NaN)) / 2;
        parts.set(id, {
          id,
          parent: owner,
          type: roleOf(id),
          pose: { ...origin, position: [mid(0), mid(1), mid(2)] },
        });
      }
      slots.set(r.slot, {
        id: r.slot,
        part: id,
        appearance: key(paint),
        substance: key("substance." + materials[paint]),
        optical:
          m.opacity !== undefined && m.opacity < 1
            ? { kind: "transmissive", transmittance: 1 - m.opacity }
            : { kind: "opaque" },
      });
    }
  }
  return { parts: [...parts.values()], slots: [...slots.values()] };
}
/** @param contact - One packed, owned collision array. @returns Real static
 * mesh address; it is deliberately independent of decorative tessellation. */
async function contactAddress(contact: Float32Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", contact);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
/** @param plan - Confirmed placements. @param shell - Complete optical shell.
 * @param deck - Walkways with both sides of every join. @param runs - Only
 * actually installed corridors. @param contact - Structural data in hall frame.
 * @param meshes - Intact result before exhibition clipping. @param lod - One
 * requested representation. @returns A resident SDK construction. Components
 * use distinct namespaces, avoiding shared anonymous batched labels. No World
 * facts, transient inspection masks or purported durable hall pins are emitted. */
export async function hallConstruction(
  plan: HallPlan,
  shell: readonly GalleryMesh[],
  deck: ReturnType<typeof decks>,
  runs: readonly Awaited<ReturnType<typeof buildModule>>[],
  contact: Float32Array<ArrayBuffer>,
  meshes: readonly GalleryMesh[],
  lod: HallDetail,
): Promise<AssetConstruction> {
  const stock = surfaces(shell);
  const parts: AssetPart[] = [
    { id: owner, type: hallType, pose: origin },
    ...stock.parts,
    ...deck.parts,
  ];
  const slots: SurfaceSlot[] = [...stock.slots, ...deck.slots];
  const attachments: AttachmentPort[] = [
    ...plan.spans.map((span) => span.port),
    ...deck.landings,
    ...deck.bridgePorts,
    ...deck.consoleMounts,
    ...deck.deckJoins.flatMap((j) => [j.ring, j.link]),
  ];
  const supports: SupportPort[] = [];
  for (const { desk, bearings, prefix } of deck.consoles) {
    // The transform belongs only on the nested root. Reapplying it to a child
    // would rotate the controls and their load-bearing shoes a second time.
    const at = (id: string) => localId(prefix + id);
    for (const p of desk.construction.parts)
      parts.push(
        p.parent === undefined
          ? { ...p, id: at(p.id), parent: owner, pose: desk.deckPose }
          : { ...p, id: at(p.id), parent: at(p.parent) },
      );
    for (const s of desk.construction.slots) slots.push({ ...s, id: at(s.id), part: at(s.part) });
    for (const p of desk.construction.supports)
      supports.push({ ...p, id: at(p.id), part: at(p.part) });
    supports.push(...bearings);
    attachments.push(desk.mount);
  }
  for (const { construction: r } of runs) {
    parts.push(...r.parts);
    slots.push(...r.slots);
    attachments.push(...r.attachments);
  }
  const ports = [...attachments, ...supports].map((p) => p.id);
  const exact = new Set(meshes.flatMap((m) => m.surfaces?.map((s) => localId(s.part)) ?? []));
  // A straight corridor plus its half profile is the maximum excursion; arcs
  // cannot exceed arc length. Reserve for the sump as well as the floor cell.
  const { c } = plan,
    extent = c.radius + (runs.length ? c.corridorLength + 5 : 1);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    body: { kind: "static" },
    bounds: { min: [-extent, -c.depth, -extent], max: [extent, c.height, extent] },
    parts,
    slots,
    attachments,
    supports,
    colliders: [
      {
        id: localId("hall.contact"),
        part: owner,
        response: "solid",
        pose: origin,
        shape: { kind: "mesh", digest: await contactAddress(contact) },
      },
    ],
    fracture: { kind: "none", reason: key("fixedShell") },
    lods: [0, 0.8, 3.5].map((deviation, level) => ({
      level,
      deviation,
      maxTriangles: hallBudget.maxTriangles,
      maxBytes: hallBudget.maxBytes,
      exactParts: level === lod ? [...exact] : [],
      ports,
    })),
  };
}
/** @param c - Resident geometry metadata before temporary roof clipping.
 * @param mesh - Actual optical buffers. @param lod - Requested level.
 * @param controls - Admitted assignment. @returns SDK's independent inspection
 * of winding, bounds, coverage, semantic references, transferred bytes and LOD.
 * This optional audit hashes the full assembly with a bounded aggregate
 * allowance. Neither a Gallery rebuild nor a slider edit hashes thousands
 * of part descriptors per frame. This is not a persisted multi-module recipe. */
export async function verifyPowerHall(
  c: AssetConstruction,
  mesh: readonly GalleryMesh[],
  lod: HallDetail,
  controls: HallPlan["c"],
) {
  const geometry = mesh.map((m, i): GeometryBatch => {
    if (!m.surfaces || !m.normals) throw new RangeError("Missing hall geometry metadata");
    return {
      id: localId("mesh." + String(i)),
      indices: m.indices,
      positions: m.positions,
      normals: m.normals,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: m.surfaces,
    };
  });
  const catalog = await canonicalHash(["star-wars:hall.resident/v1"]);
  const record = {
    provider: key("resident"),
    outputType: hallType,
    packageDigest: catalog,
    catalog,
    dependencyFingerprint: await canonicalHash(controls),
    recipeVersion: 1,
    construction: c,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", record], {
    ...assetRecipeLimits,
    maxArrayItems: hallBudget.maxRecords,
    maxNodes: hallBudget.maxRecords * 24,
    maxBytes: hallBudget.maxRecords * 384,
  });
  return validateBuiltAsset(
    { ...record, digest },
    { schemaVersion: 1, recipe: digest, level: lod, geometry },
    hallBudget,
  );
}
