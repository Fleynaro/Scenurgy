import type {
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  GalleryModel,
  GeometryBatch,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { sealAssetRecipe, validateBuiltAsset } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import type { Cell, Run, Socket } from "../plan/spatial";
import type { LevelPlan } from "../plan/search";
import { recipeChannels } from "../plan/spec";
import { passageAttachment } from "../plan/connection";
import { Skin, substance } from "./surface";
import type { Detail } from "./surface";
import { chamber } from "./room";
import { corridor } from "./corridor";

export const staticPose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const symbol = (name: string) => parseSymbol("levels:" + name, "");
const local = (name: string) => parseLocalId(name, "");
export const detailBudget = { triangles: 100000, bytes: 8 * 1024 * 1024 };
export const levelBudget = { triangles: 390000, bytes: 32 * 1024 * 1024 };
/** @param data - Canonical typed bytes. @returns Real contact mesh address. */
export async function fingerprint(data: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
}
/** @param owner - Module. @param ports - Actual sockets. @param reverse -
 * Sweep faces point toward rooms. @returns Shared-frame poses using +X. */
export function sockets(
  owner: string,
  ports: readonly Socket[],
  reverse: boolean,
): AttachmentPort[] {
  return ports.map((s, i) =>
    passageAttachment(
      owner,
      owner + ".port." + (reverse ? String(i) : s.via),
      s,
      reverse ? "sweep" : "room",
    ),
  );
}
/** @param skin - Writer. @param ports - Interfaces. @param mesh - Buffers.
 * @param digest - Contact address. @returns Checked resident construction.
 * Part poses use asset-aligned frames at the centroid of the first patch. */
function construction(
  skin: Skin,
  ports: AttachmentPort[],
  mesh: readonly GalleryMesh[],
  digest: string,
): AssetConstruction {
  const owner = local(skin.prefix),
    partMap = new Map<string, AssetPart>(),
    slots = new Map<string, SurfaceSlot>();
  // Tight read-back matters for large, disconnected spatial indices. Do not
  // stamp the overall operating envelope onto every small socket or door.
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const root = {
    id: owner,
    type: symbol(skin.prefix.startsWith("cell.") ? "Chamber" : "Passage"),
    pose: staticPose,
  };
  for (const item of mesh) {
    for (let i = 0; i < item.positions.length; i += 3)
      for (const axis of [0, 1, 2] as const) {
        const value = item.positions[i + axis] ?? NaN;
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
      }
    const p = Array.from(skin.groups.keys()).find((k) => item.material === "levels:" + k);
    if (!p) throw new Error("Unbound level appearance");
    for (const s of item.surfaces ?? []) {
      if (!partMap.has(s.part)) {
        const kind = skin.types.get(s.part) ?? "fitting",
          vtx = item.positions;
        let x = 0,
          y = 0,
          z = 0;
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
          const v = 3 * (item.indices[i] ?? 0);
          x += vtx[v] ?? 0;
          y += vtx[v + 1] ?? 0;
          z += vtx[v + 2] ?? 0;
        }
        const position: Vec3 = [x / s.indexCount, y / s.indexCount, z / s.indexCount];
        partMap.set(s.part, {
          id: local(s.part),
          type: symbol(kind),
          parent: owner,
          pose: { ...staticPose, position },
        });
      }
      if (!slots.has(s.slot))
        slots.set(s.slot, {
          id: s.slot,
          part: local(s.part),
          substance: symbol(substance(p, skin.style)),
          appearance: symbol(p),
          optical:
            p === "glass"
              ? { kind: "transmissive", transmittance: 1 - skin.style.glass }
              : { kind: "opaque" },
        });
    }
  }
  const parts = [...partMap.values()];
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min, max },
    body: { kind: "static" },
    parts: [root, ...parts],
    slots: [...slots.values()],
    supports: [],
    attachments: ports,
    colliders: [
      {
        id: local(skin.prefix + ".contact"),
        part: owner,
        response: "solid",
        pose: staticPose,
        shape: { kind: "mesh", digest },
      },
    ],
    fracture: { kind: "none", reason: symbol("staticShell") },
    lods: [0, 1, 2].map((level) => ({
      level,
      deviation: [0, 0.8, 3.5][level] ?? 3.5,
      maxBytes: detailBudget.bytes,
      maxTriangles: detailBudget.triangles,
      exactParts: level === skin.lod ? parts.map((p) => p.id) : [],
      ports: ports.map((p) => p.id),
    })),
  };
}
export type AssemblyModule = Cell | Run;
/** @param module - Placed geometry. @returns Stable address shared by all LODs. */
export function address(module: AssemblyModule) {
  return ("outline" in module ? "cell." : "link.") + module.id;
}
/** @param module - Placed geometry. @param seed - Cosmetic variation.
 * @param lod - Demand. @param signal - Optional fence. @returns Checked
 * draws, contact and surface map. Never touches World or a renderer. */
export async function buildModule(
  module: AssemblyModule,
  seed: number,
  lod: Detail,
  signal?: AbortSignal,
  galleryGate = false,
) {
  signal?.throwIfAborted();
  const skin = new Skin(address(module), module.finish, lod, seed),
    room = "outline" in module;
  const mechanism = room ? undefined : corridor(skin, module, false, galleryGate);
  if (room) chamber(skin, module);
  const mesh = skin.meshes(),
    contact = new Float32Array(skin.contact);
  if (!contact.length) throw new RangeError("Missing static envelope");
  const port = sockets(skin.prefix, room ? module.ports : [module.a, module.b], !room);
  const digest = await fingerprint(new Uint8Array(contact.buffer));
  signal?.throwIfAborted();
  const geometry: GeometryBatch[] = mesh.map((m, i) => {
    if (!m.normals || !m.surfaces) throw new RangeError("Missing geometry metadata");
    return {
      id: local("g" + String(i)),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const declared = construction(skin, port, mesh, digest);
  const installation = await canonicalHash(["levels:resident/v1", skin.prefix]);
  const recipe = await sealAssetRecipe({
    provider: symbol("surface"),
    outputType: declared.parts[0]?.type ?? symbol("Chamber"),
    catalog: installation,
    packageDigest: installation,
    dependencyFingerprint: await canonicalHash([
      { ...module, finish: recipeChannels(module.finish) },
      seed,
      lod,
    ]),
    recipeVersion: 1,
    construction: declared,
  });
  const stats = validateBuiltAsset(recipe, {
    schemaVersion: 1,
    recipe: recipe.digest,
    geometry,
    level: lod,
  });
  signal?.throwIfAborted();
  if (!stats.bounds) throw new RangeError("Empty module");
  return {
    mesh,
    contact,
    digest,
    construction: declared,
    stats,
    recipe,
    ...(mechanism ? { mechanism } : {}),
  };
}
/** @param plan - Certified dimensional witness. @param lod - Demand.
 * @param only - Optional exact individual occurrence. @param signal -
 * Abort fence. @returns Complete level or an explicit resource refusal. */
export async function levelModel(
  plan: LevelPlan,
  lod: Detail,
  only?: string,
  signal?: AbortSignal,
  galleryGate = false,
): Promise<GalleryModel> {
  const meshes: GalleryMesh[] = [],
    controls: MechanismControl[] = [];
  let triangles = 0,
    bytes = 0,
    parts = 0,
    ports = 0,
    contacts = 0;
  for (const module of [...plan.rooms, ...plan.links]) {
    if (only !== undefined && only !== address(module)) continue;
    const out = await buildModule(module, plan.seed, lod, signal, galleryGate);
    if (out.mechanism) controls.push(out.mechanism);
    triangles += out.stats.triangles;
    bytes += out.stats.bytes;
    parts += out.construction.parts.length;
    contacts += out.contact.length / 9;
    ports += out.construction.attachments.length;
    if (bytes > levelBudget.bytes || triangles > levelBudget.triangles)
      throw new RangeError("Level render budget exhausted");
    meshes.push(...out.mesh);
  }
  if (!meshes.length) throw new RangeError("Unknown module address");
  return {
    meshes,
    ...(controls.length ? { mechanisms: { schemaVersion: 1, controls } } : {}),
    facts: {
      LOD: lod,
      Parts: parts,
      Ports: ports,
      "Contact faces": contacts,
      "Plan trials": plan.trials,
    },
  };
}
