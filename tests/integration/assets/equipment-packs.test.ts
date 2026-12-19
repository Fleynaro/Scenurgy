import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import type { GalleryMesh, GalleryModel, OutfitPreset } from "@scenurgy/asset-sdk";
import city, { outfits as commuter } from "@scenurgy/wardrobe-deprecated-pack/wearables";
import patrol, { outfits as fleet } from "@scenurgy/star-wars-pack/wearables";

const offers = [...city, ...patrol];
const levels = ["near", "mid", "far"] as const;
const blend = { saurian: 0.35, lynx: 0.3, reef: 0.35 };

/** @param mesh - One emitted wearable draw.
 * @returns Number of actual collapsed or reversed faces, independent of the
 * provider's claimed material, skin thickness and vertex count. */
function inverted(mesh: GalleryMesh) {
  let invalid = 0;
  const { positions: p, normals: n, indices: t } = mesh;
  if (!n || !mesh.skin) throw Error("Missing fit streams");
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * (t[i] ?? NaN),
      b = 3 * (t[i + 1] ?? NaN),
      c = 3 * (t[i + 2] ?? NaN);
    const ux = (p[b] ?? NaN) - (p[a] ?? NaN),
      uy = (p[b + 1] ?? NaN) - (p[a + 1] ?? NaN),
      uz = (p[b + 2] ?? NaN) - (p[a + 2] ?? NaN);
    const vx = (p[c] ?? NaN) - (p[a] ?? NaN),
      vy = (p[c + 1] ?? NaN) - (p[a + 1] ?? NaN),
      vz = (p[c + 2] ?? NaN) - (p[a + 2] ?? NaN);
    const nx = (n[a] ?? NaN) + (n[b] ?? NaN) + (n[c] ?? NaN),
      ny = (n[a + 1] ?? NaN) + (n[b + 1] ?? NaN) + (n[c + 1] ?? NaN),
      nz = (n[a + 2] ?? NaN) + (n[b + 2] ?? NaN) + (n[c + 2] ?? NaN);
    if (!(nx * (uy * vz - uz * vy) + ny * (uz * vx - ux * vz) + nz * (ux * vy - uy * vx) > 0))
      invalid++;
  }
  return invalid;
}

/** @param model - Actual runtime geometry. @returns Exact pick owners, not batch names. */
function owners(model: GalleryModel) {
  return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
}

/** @param set - First preset of the installed provider. @returns Explicit pins. */
function pins(set: OutfitPreset | undefined) {
  if (!set) throw Error("Missing outfit");
  return set.providers.map((provider) => ({ provider }));
}

describe("installed modular garment packs", () => {
  for (const [name, set] of [
    ["commuter", commuter[0]],
    ["patrol", fleet[0]],
  ] as const)
    it(name + " uses measured skin and progressively cheaper real LOD", async () => {
      let previous = Infinity;
      for (const lod of levels) {
        const body = await buildEquipmentBody("human", { lod });
        const model = composeOutfit(body, offers, pins(set));
        expect(model.rig).toBe(body.model.rig);
        expect(model.facts?.Equipped).toBe(pins(set).length);
        const meshes = model.meshes.filter((m) => m.part.includes("/"));
        expect(meshes.length).toBeGreaterThan(0);
        const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
        expect(triangles).toBeLessThan(previous);
        previous = triangles;
        for (const m of meshes) expect(inverted(m), m.part).toBe(0);
        const ids = owners(model);
        expect(
          ids.has(
            name === "patrol" ? "star-wars.patrol.helmet/screen" : "wardrobe.glasses/left.lens",
          ),
        ).toBe(true);
        expect(
          ids.has(
            name === "patrol" ? "star-wars.patrol.cuirass/carapace" : "wardrobe.backpack/hold",
          ),
        ).toBe(true);
      }
    });

  it("refits mixed morphology while retaining the tail and covering the dorsal profile", async () => {
    const body = await buildEquipmentBody("species", { ...blend, lod: "near" });
    const model = composeOutfit(body, offers, pins(fleet[0]).reverse());
    const ids = owners(model);
    expect(ids.has("star-wars.patrol.cuirass/fin.fairing")).toBe(true);
    expect(ids.has("star-wars.patrol.helmet/dome")).toBe(true);
    expect(body.regions.tail?.every((id) => ids.has(id))).toBe(true);
    expect(body.regions.head?.some((id) => ids.has(id))).toBe(false);
    for (const m of model.meshes) if (m.part.includes("/")) expect(inverted(m), m.part).toBe(0);
  });

  it("respects closed visor occupancy and explicitly rejects unsupported crown envelopes", async () => {
    const drake = await buildEquipmentBody("species", { drake: 1, lod: "near" });
    const helmet = { provider: "star-wars.patrol.helmet" };
    expect(() => composeOutfit(drake, offers, [helmet])).toThrow(/crown/iu);
    const human = await buildEquipmentBody("human", { lod: "far" });
    expect(() => composeOutfit(human, offers, [helmet, { provider: "wardrobe.glasses" }])).toThrow(
      /eyewear|conflict/iu,
    );
    expect(() => composeOutfit(human, offers, [{ ...helmet, values: { scratches: 16 } }])).toThrow(
      /scratch/iu,
    );
  });

  it("mixes independent providers and changes surfaces only on the addressed item", async () => {
    const body = await buildEquipmentBody("human", {
      lod: "near",
      fat: 0.8,
      muscle: 0.72,
      height: 1.52,
    });
    const base = [
      { provider: "wardrobe.jacket" },
      { provider: "wardrobe.trousers" },
      { provider: "star-wars.patrol.boots" },
    ];
    const a = composeOutfit(body, offers, [
      ...base,
      { provider: "star-wars.patrol.belt", values: { pouches: 0 } },
    ]);
    const b = composeOutfit(
      body,
      offers,
      [...base, { provider: "star-wars.patrol.belt", values: { pouches: 6 } }].reverse(),
    );
    expect(owners(a).has("star-wars.patrol.belt/pouch.0")).toBe(false);
    expect(owners(b).has("star-wars.patrol.belt/pouch.5")).toBe(true);
    const shoe = (m: GalleryModel) =>
      m.meshes.find((x) => x.part.startsWith("star-wars.patrol.boots/"));
    expect(shoe(a)?.positions).toBeDefined();
    expect(shoe(a)?.positions).toEqual(shoe(b)?.positions);
  });
});
