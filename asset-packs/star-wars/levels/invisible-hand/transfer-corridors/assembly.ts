import { need } from "./safe";
import {
  GallerySurfaceMapBudget,
  sealAssetRecipe,
  validateBuiltAsset,
  type GalleryMesh,
  type AssetConstruction,
  type SurfaceSlot,
  type AssetPart,
  type GeometryBatch,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import type { buildModule } from "@scenurgy/levels-pack";
import { local, sym, substances, type Paint } from "./identity";
import type { Skin } from "./surface";
import type { Detail } from "./controls";

type Bare = Awaited<ReturnType<typeof buildModule>>;
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const budget = { maxTriangles: 115000, maxBytes: 12 * 1024 * 1024, maxRecords: 8192 };
/** @param draws - Intact gallery output. @returns Presentation-only
 * masking of complete pick ranges. Native positions remain in the same
 * module frame. No mutation of contact or the published optical truth. */
export function cut(draws: readonly GalleryMesh[]): GalleryMesh[] {
  return draws.flatMap((m) => {
    const visible = (m.surfaces ?? []).filter(
      (s) =>
        !/(?:^|\.)(?:right|ceiling|roof|crown|overhead)(?:\.|$)/u.test(s.part) &&
        !/(?:^|\.)(?:hoop|bay\.\d+)\.starboard\./u.test(s.part + "."),
    );
    if (!visible.length) return [];
    if (visible.length === m.surfaces?.length) return [m];
    const indices = new Uint16Array(visible.reduce((n, s) => n + s.indexCount, 0));
    let p = 0;
    const surfaces = visible.map((s) => {
      indices.set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), p);
      const q = { ...s, firstIndex: p };
      p += s.indexCount;
      return q;
    });
    return [{ ...m, surfaces, indices }];
  });
}
/** @param w - Authored kit evidence. @param custom - Additional batches.
 * @param shell - Native Levels structural sweep. @returns Full construction.
 * Physical membership is signed with a hash of the actual combined contact,
 * not a hash of a subset or of the chosen visual LOD. */
export async function assemble(w: Skin, custom: GalleryMesh[], shell?: Bare) {
  const intact = [...(shell?.mesh ?? []), ...custom],
    contact = new Float32Array((shell?.contact.length ?? 0) + w.solid.length);
  if (shell) contact.set(shell.contact);
  contact.set(w.solid, shell?.contact.length ?? 0);
  if (!contact.length) throw RangeError("Missing transfer contact");
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  const root = local(w.prefix),
    parts: AssetPart[] = [
      { id: root, pose: origin, type: sym("part.shell") },
      ...(shell?.construction.parts ?? []),
    ];
  const mounts = w.mounts;
  const ports = [
    ...(shell?.construction.attachments ?? []),
    ...mounts.flatMap(({ face, part }) => (shell ? [face, part] : [part])),
  ];
  const slots: SurfaceSlot[] = [...(shell?.construction.slots ?? [])];
  type Triple = [number, number, number];
  const min: Triple = [Infinity, Infinity, Infinity],
    max: Triple = [-Infinity, -Infinity, -Infinity];
  const centres = new Map<string, Vec3>([[w.prefix, [0, 0, 0]]]);
  const atlas = new GallerySurfaceMapBudget();
  let triangles = 0,
    bytes = 0;
  for (const m of intact) {
    const p = m.positions;
    triangles += m.indices.length / 3;
    bytes +=
      p.byteLength +
      m.indices.byteLength +
      (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) +
      atlas.bytes(m.surfaceMap, p.length / 3);
    for (let i = 0; i < p.length; i += 3)
      for (const axis of [0, 1, 2] as const) {
        min[axis] = Math.min(min[axis], need(p[i + axis]));
        max[axis] = Math.max(max[axis], need(p[i + axis]));
      }
    if (!custom.includes(m)) continue;
    const paint = m.material.slice("star-wars:transfer.finish.".length) as Paint;
    for (const s of m.surfaces ?? []) {
      const part = local(s.part);
      slots.push({
        id: s.slot,
        part,
        appearance: parseSymbol(m.material, ""),
        substance: parseSymbol("star-wars:" + substances[paint], ""),
        optical: { kind: "opaque" },
      });
      // Authored occurrences have a coordinate frame at the centroid of their
      // first material's real indexed samples, not at a global batch pivot.
      if (!centres.has(part)) {
        let x = 0,
          y = 0,
          z = 0;
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
          const k = 3 * need(m.indices[i]);
          x += need(p[k]);
          y += need(p[k + 1]);
          z += need(p[k + 2]);
        }
        centres.set(part, [x / s.indexCount, y / s.indexCount, z / s.indexCount]);
      }
    }
  }
  for (const [name, role] of w.roles) {
    let parent = name.slice(0, name.lastIndexOf("."));
    while (!centres.has(parent) && parent.includes("."))
      parent = parent.slice(0, parent.lastIndexOf("."));
    const a = need(centres.get(parent)),
      b = need(centres.get(name));
    parts.push({
      id: local(name),
      parent: local(parent),
      type: sym("part." + role),
      pose: { position: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], rotation: origin.rotation },
    });
  }
  if (
    parts.length + ports.length + slots.length + 4 > budget.maxRecords ||
    triangles > budget.maxTriangles ||
    bytes > budget.maxBytes
  )
    throw RangeError("Subdivide transfer run at a Levels seam");
  const actual = Array.from(new Set(slots.map((s) => s.part)));
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min, max },
    body: { kind: "static" },
    parts,
    slots,
    attachments: ports,
    supports: [],
    colliders: [
      {
        id: local(w.prefix + ".shell"),
        part: root,
        response: "solid",
        pose: origin,
        shape: { kind: "mesh", digest },
      },
    ],
    fracture: { kind: "none", reason: sym("rigid") },
    lods: [0, 0.25, 0.72].map((deviation, level) => ({
      level,
      deviation,
      maxBytes: budget.maxBytes,
      maxTriangles: budget.maxTriangles,
      exactParts: level === w.lod ? actual : [],
      ports: ports.map((p) => p.id),
    })),
  };
  const meshes = w.c.cutaway ? cut(intact) : intact;
  return {
    meshes,
    intact,
    contact,
    construction,
    ports,
    mounts,
    facts: {
      LOD: w.lod,
      Triangles: triangles,
      "Mesh bytes": bytes,
      "Contact faces": contact.length / 9,
      "Panel mounts": mounts.length,
      Parts: parts.length,
    },
  };
}
/** @param construction - Prepared operating model. @param intact - Complete
 * unmasked buffers. @param lod - Requested representation. @returns Measured
 * SDK result; keep this audit off the interactive slider path. */
export async function verifyTransfer(
  construction: AssetConstruction,
  intact: readonly GalleryMesh[],
  lod: Detail,
) {
  const catalog = await canonicalHash(["star-wars:transfer/v1"]);
  const recipe = await sealAssetRecipe({
    provider: sym("resident"),
    catalog,
    packageDigest: catalog,
    dependencyFingerprint: await canonicalHash([construction.bounds, lod]),
    recipeVersion: 1,
    construction,
  });
  const geometry = intact.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw RangeError("No transfer metadata");
    return {
      id: local("plate." + String(i)),
      positions: m.positions,
      indices: m.indices,
      normals: m.normals,
      surfaces: m.surfaces,
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
      ...(m.colors ? { colors: m.colors } : {}),
    };
  });
  return validateBuiltAsset(
    recipe,
    { schemaVersion: 1, recipe: recipe.digest, geometry, level: lod },
    budget,
  );
}
