import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import {
  outwardTriangle,
  type GalleryMesh,
  type GalleryModel,
  type WearablePoint as V,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import {
  charactersManifest1_3,
  linkSpecies,
  speciesParameters,
  speciesPalette,
} from "@scenurgy/characters-pack";
import cards from "@scenurgy/characters-pack/gallery";
import wardrobe, { outfits } from "@scenurgy/wardrobe-pack/wearables";

const axes = [0, 1, 2] as const;
const tee = [{ provider: "wardrobe.tee" }];

/** @param name - Public gallery preset. @param lod - Actual requested detail.
 * @returns The undressed provider model including the original chest and both arms. */
async function figure(name: string, lod: string) {
  const card = cards.find((c) => c.presets.some((p) => p.name === name));
  const preset = card?.presets.find((p) => p.name === name);
  if (!card?.equipmentBody || !preset) throw Error("Missing character " + name);
  return card.equipmentBody({ ...preset.values, lod });
}

/** @param model - Unmasked, material-batched character. @returns Original skin draw. */
function skin(model: GalleryModel) {
  const draw = model.meshes.find((m) => m.surfaces?.some((s) => s.part === "leftUpperArm"));
  if (!draw) throw Error("Missing shared skin");
  return draw;
}

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** @param a - First point. @param b - Second. @param c - Third.
 * @returns Independent collision witness in metres, not builder normals. */
function face(a: V, b: V, c: V) {
  const edges = [sub(b, a), sub(c, b), sub(a, c)];
  const normal = cross(sub(b, a), sub(c, a));
  return {
    a,
    b,
    c,
    edges,
    normal,
    corners: [a, b, c],
    lo: axes.map((k) => Math.min(a[k], b[k], c[k])),
    hi: axes.map((k) => Math.max(a[k], b[k], c[k])),
  };
}
type Face = ReturnType<typeof face>;

/** Separating axes for two finite triangles, including in-plane edge normals
 * for coplanar faces. Not the segment-volume predicate in the body builder.
 * @param f - First face. @param g - Second face.
 * @param welded - Only intra-layer neighbours may meet at a common vertex.
 * @returns True on any residual contact including grazing. */
function touches(f: Face, g: Face, welded = false) {
  for (const k of axes)
    if ((f.lo[k] ?? NaN) > (g.hi[k] ?? NaN) || (g.lo[k] ?? NaN) > (f.hi[k] ?? NaN)) return false;
  if (
    welded &&
    f.corners.some((a) => g.corners.some((b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]))
  )
    return false;
  const separates = (v: V) => {
    const a = dot(v, f.a),
      b = dot(v, f.b),
      c = dot(v, f.c);
    const x = dot(v, g.a),
      y = dot(v, g.b),
      z = dot(v, g.c);
    return Math.min(a, b, c) > Math.max(x, y, z) || Math.max(a, b, c) < Math.min(x, y, z);
  };
  if (separates(f.normal) || separates(g.normal)) return false;
  for (const e of f.edges) {
    if (separates(cross(e, f.normal))) return false;
    for (const d of g.edges) if (separates(cross(e, d))) return false;
  }
  return !g.edges.some((e) => separates(cross(e, g.normal)));
}

/** @param mesh - Bind-space source or derived draw.
 * @param count - Number of triangles in this inspection window.
 * @returns Actual faces, retaining source triangle order. */
function triangles(mesh: GalleryMesh, count: number) {
  const read = (i: number): V => {
    const j = 3 * (mesh.indices[i] ?? -1),
      p = mesh.positions;
    if (j < 0 || j + 2 >= p.length) throw Error("Missing triangle corner");
    return [p[j] ?? NaN, p[j + 1] ?? NaN, p[j + 2] ?? NaN];
  };
  return Array.from({ length: count }, (_, i) =>
    face(read(i * 3), read(i * 3 + 1), read(i * 3 + 2)),
  );
}

/** @param source - Undressed body. @param model - Composition to inspect.
 * @param part - Exact source region; never infer it from colour or draw order.
 * @param welds - Position by original skin vertex across independent cuts.
 * @param count - Optional prefix in faces. @returns Matching input/output windows. */
function checkRegion(
  source: GalleryMesh,
  model: GalleryModel,
  part: string,
  welds: Map<number, V>,
  count?: number,
) {
  const region = source.surfaces?.find((s) => s.part === part);
  const draw = model.meshes.find(
    (m) => m.fitRegion === part && m.part === "wardrobe.tee/fabric." + part,
  );
  if (!region || !draw?.normals || !draw.skin || !source.skin)
    throw Error("Incomplete region " + part);
  const ids = source.indices.subarray(region.firstIndex, region.firstIndex + region.indexCount);
  const keys = Array.from(new Set(ids)).sort((a, b) => a - b);
  expect(draw.positions.length).toBe(3 * keys.length);
  expect(draw.indices.length).toBe(ids.length);
  expect(draw.indices.every((j, i) => keys[j] === ids[i])).toBe(true);
  for (let i = 0; i < ids.length; i += 3)
    if (!outwardTriangle(draw.positions, draw.normals, draw.indices, i))
      throw Error("Folded " + part);
  let shared = 0;
  for (const [local, key] of keys.entries()) {
    for (const k of ["indices", "weights"] as const)
      for (let j = 0; j < 4; j++)
        if (draw.skin[k][4 * local + j] !== source.skin[k][4 * key + j])
          throw Error("Detached " + part);
    const p = draw.positions;
    const v: V = [p[3 * local] ?? NaN, p[3 * local + 1] ?? NaN, p[3 * local + 2] ?? NaN];
    const other = welds.get(key);
    if (other) {
      expect(v).toEqual(other);
      shared++;
    } else welds.set(key, v);
  }
  if (part !== "chest") expect(shared).toBeGreaterThan(0);
  const limit = count ?? ids.length / 3;
  return { body: triangles({ ...source, indices: ids }, limit), cloth: triangles(draw, limit) };
}

/** @param a - One surface. @param b - Other surface. @param same - Same layer.
 * @returns Number of contacts outside the shared seam. */
function hits(a: Face[], b: Face[], same = false) {
  let n = 0;
  for (const x of a) for (const y of b) if (touches(x, y, same)) n++;
  return n;
}

for (const [name, lod, sides] of [
  ["Stonekin", "mid", 24],
  ["Ash drake", "near", 32],
  ["Mira", "near", 32],
] as const)
  it("keeps the first two sleeve strips clear on " + name + " " + lod, async () => {
    const body = await figure(name, lod);
    const source = skin(body.model);
    const outfit = composeOutfit(body, wardrobe, tee);
    const welds = new Map<number, V>();
    // Exact face counts from the original unrelieved fit, per owner.
    // A material batch also carries head and neck; growth there should
    // neither trip this budget nor mask missing faces under a sleeve.
    const faces = (part: string) =>
      (source.surfaces?.find((entry) => entry.part === part)?.indexCount ?? NaN) / 3;
    expect(faces("chest")).toBe(lod === "mid" ? 720 : 1472);
    for (const side of ["left", "right"]) {
      expect(faces(side + "UpperArm")).toBe(lod === "mid" ? 576 : 960);
      expect(faces(side + "Forearm")).toBe(lod === "mid" ? 336 : 704);
    }
    const chest = checkRegion(source, outfit, "chest", welds);
    for (const part of ["leftUpperArm", "rightUpperArm"]) {
      // Two triangles per quad and two strips including the former fold.
      const arm = checkRegion(source, outfit, part, welds, 4 * sides);
      expect(hits(arm.body, chest.body, true)).toBe(0);
      expect(hits(arm.cloth, chest.cloth, true)).toBe(0);
      expect(hits(arm.cloth, chest.body)).toBe(0);
      expect(hits(arm.body, chest.cloth)).toBe(0);
      expect(hits(arm.cloth, arm.body)).toBe(0);
    }
    if (name === "Stonekin") {
      // Captured bind-space triangle from the failing c51610b left upper arm,
      // not regenerated by undoing a known offset. The rib mesh is unchanged.
      const folded = face(
        [0.15882501006126404, 0.9621041417121887, 0.013425509445369244],
        [0.16109035909175873, 0.9629271030426025, 0.018688613548874855],
        [0.15495377779006958, 0.9644678235054016, 0.029421383515000343],
      );
      expect(hits([folded], chest.body, true)).toBe(3);
      expect(composeOutfit(body, wardrobe, [{ provider: "wardrobe.jacket" }]).facts?.Equipped).toBe(
        1,
      );
    }
    for (const label of ["City commuter", "Alpine trail"]) {
      const set = outfits.find((o) => o.name === label);
      if (!set) throw Error("Missing outfit " + label);
      const picks = set.providers.map((provider) => ({ provider }));
      const full = composeOutfit(body, wardrobe, picks);
      expect(full.facts?.Equipped).toBe(picks.length);
      expect(full.rig).toBe(body.model.rig);
    }
  });

it("retains the pre-Studio broad frame and fits the current tee at all levels", async () => {
  // Short SHA-256 fingerprints of the original c51610b skin draw. Bind
  // those bytes to the pre-Studio edition, not the editable gallery body.
  // The latter still has to support the same three wardrobe compositions.
  const stock = speciesParameters({
    orc: 1,
    hair: "ponytail",
    hairColor: 0x201b1d,
    top: "none",
    bottom: "none",
    shoes: "none",
  });
  for (const [lod, hash] of [
    ["near", "052a1b76a8f5e318"],
    ["mid", "bb03214808db14cc"],
    ["far", "b71e023fb025dc05"],
  ] as const) {
    const body = await figure("Orc", lod);
    const level = ["near", "mid", "far"].indexOf(lod);
    const m = skin(
      await buildGalleryProvider(
        charactersManifest1_3,
        (pin) => linkSpecies(pin, false, false),
        stock,
        level,
        1,
        speciesPalette(stock, level),
        undefined,
        "assembly",
      ),
    );
    if (!m.normals) throw Error("Missing normals");
    expect(
      createHash("sha256")
        .update(m.positions)
        .update(m.normals)
        .update(m.indices)
        .digest("hex")
        .slice(0, 16),
    ).toBe(hash);
    expect(composeOutfit(body, wardrobe, tee).facts?.Equipped).toBe(1);
  }
});
