import { expect, it } from "vitest";
import { defineWearable, WearableMesh, type WearableLayer } from "@scenurgy/asset-sdk";
import characters from "@scenurgy/characters-deprecated-pack/gallery";
import { discover, measure } from "../../apps/client/gallery/catalog";
import {
  fitting,
  initialLook,
  isGarment,
  piece,
  readLook,
  sameLook,
  saveLook,
} from "../../apps/client/gallery/wardrobe";
import { buildPreview, discoverWardrobe } from "../../apps/client/gallery/wardrobe-registry";

/** A new pack, unrelated IDs and a real joint on the installed rig. The panel should
 * follow the selected wearer's chest, without the viewer knowing this joint exists.
 * @param id - Independent provider pin.
 * @param layer - Ordered occupancy claim.
 * @param sealed - Whether a closed fit forbids other layers.
 * @returns An executable test provider, never a baked preview. */
function clasp(id: string, layer: WearableLayer, sealed = false) {
  return defineWearable(
    {
      id,
      name: id,
      category: "cosmetic",
      slots: ["body:torso"],
      layer,
      exclusiveSlots: sealed ? ["body:torso"] : [],
      fields: [{ kind: "range", key: "length", label: "Length", min: 2, max: 5, step: 1 }],
      defaults: { length: 3 },
      coverage: [],
      anchors: ["chest"],
      clearance: 0,
      thickness: 0.002,
      build(ctx) {
        const mesh = new WearableMesh(ctx.body.level);
        const anchor = ctx.anchor("chest");
        const [x, y, z] = anchor.at;
        mesh.panel(
          "plaque",
          { material: "test.frost", color: [0.1, 0.3, 0.4], roughness: 0.3 },
          ctx.joint(anchor.joint),
          [x, y, z + 0.18],
          [Number(ctx.values.length) / 100, 0.02, 0.01],
        );
        return mesh.build();
      },
    },
    ["humanoid"],
    "1.2.3",
  );
}

/** @returns Two independent sources, with a set requiring both in reverse discovery order. */
async function installed() {
  const registry = await discoverWardrobe(
    discover({
      "./bodies/gallery.ts": () =>
        Promise.resolve({ default: characters.map((c) => ({ ...c, equipmentDefaults: [] })) }),
    }),
    {
      "./later/wearables.ts": () =>
        Promise.resolve({ default: [clasp("rim", "base"), clasp("lid", "armor", true)] }),
      "./early/wearables.ts": () =>
        Promise.resolve({
          default: [clasp("feather", "outer"), clasp("rivet", "outer")],
          outfits: [{ name: "Pair", providers: ["rim", "feather"] }],
        }),
    },
  );
  const catalog = structuredClone(registry.catalog);
  const cards = new Map(catalog.items.filter(isGarment).map((c) => [c.wearable.id, c]));
  const card = (key: string) => {
    const item = cards.get(key);
    if (!item) throw Error("Expected installed wearable " + key);
    return item;
  };
  // The legacy Studio model is standalone. Exercise cross-body imports from
  // an actual equipment workbench, not from its similarly named gallery card.
  const human = catalog.items.find((c) => c.key === "bodies/human-procedural");
  const standalone = catalog.items.find((c) => c.key === "bodies/human");
  const species = catalog.items.find((c) => c.key === "bodies/species");
  if (!human?.acceptsEquipment || !species?.acceptsEquipment || !standalone)
    throw Error("Expected two fitting bodies and one standalone model");
  return { registry, catalog, cards, card, human, species, standalone };
}

it("discovers a cross-pack set without serializing builders; replaces only incompatible layers", async () => {
  const { catalog, cards, card } = await installed();
  expect(catalog.warnings).toEqual([]);
  expect(catalog.outfits).toEqual([{ name: "Pair", providers: ["rim", "feather"] }]);
  const old = [{ ...piece(card("rim")), values: { length: 5 } }, piece(card("rivet"))];
  const next = fitting(cards, old, [card("rim"), card("feather")]);
  expect(next.removed).toEqual(["rivet"]);
  expect(next.outfit[0]).toBe(old[0]);
  expect(next.outfit[1]).toEqual(piece(card("feather")));
  expect(fitting(cards, next.outfit, [card("lid")]).removed).toEqual(["rim", "feather"]);
  expect(old[1]?.provider).toBe("rivet");
});

it("opens an explicitly linked preset on the garment, not on its wearer", async () => {
  const { catalog, card, human } = await installed();
  const entry = card("rim");
  const linked = {
    ...entry,
    presets: [...entry.presets, { name: "Long", description: "Long clasp", values: { length: 5 } }],
  };
  const defaultLook = initialLook(catalog, entry);
  const selected = initialLook(catalog, linked, 1);
  expect(selected.key).toBe(defaultLook.key);
  expect(selected.values).toEqual(defaultLook.values);
  expect(selected.outfit).toEqual([{ ...piece(entry), values: { length: 5 } }]);
  expect(initialLook(catalog, linked, 99)).toEqual(defaultLook);
  expect(initialLook(catalog, human, 1).values).toEqual(human.presets[1]?.values);
});

it("round-trips the complete recipe, rejects partial, conflicting, unavailable and stale garments, and preserves v1", async () => {
  const { catalog, card, human, species, standalone } = await installed();
  const initial = initialLook(catalog, human);
  expect(saveLook(initial)).toEqual({ version: 1, builder: human.key, values: initial.values });
  expect(readLook(catalog, human, saveLook(initial))).toEqual(initial);
  const look = {
    ...initialLook(catalog, species),
    outfit: [piece(card("rim")), piece(card("rivet"))],
  };
  const saved = saveLook(look);
  expect(standalone.acceptsEquipment).toBeUndefined();
  expect(() => readLook(catalog, standalone, saved)).toThrow(
    "Choose a settings file for this builder.",
  );
  const clone = readLook(catalog, human, structuredClone(saved));
  expect(sameLook(clone, look)).toBe(true);
  const first = piece(card("rim"));
  expect(
    sameLook(
      { ...clone, outfit: [{ ...first, values: { length: 5 } }, piece(card("rivet"))] },
      look,
    ),
  ).toBe(false);
  for (const outfit of [
    [{ ...first, values: { length: 2.5 } }],
    [{ ...first, values: {} }],
    [{ ...first, provider: "missing" }],
    [{ ...first, providerVersion: "9.9.9" }],
    [first, piece(card("lid"))],
    [first, first],
    [],
  ])
    expect(() => readLook(catalog, human, { ...saved, outfit })).toThrow();
});

it("builds an actual bound thumbnail, re-fits on another body and never substitutes a missing selection", async () => {
  const { registry, catalog, card, species } = await installed();
  const preview = card("rim");
  const cover = await buildPreview(registry, preview.key);
  const look = initialLook(catalog, preview);
  expect(measure(cover).triangles).toBeGreaterThan(0);
  const panel = (model: typeof cover) =>
    model.meshes.find((mesh) => mesh.material === "test.frost");
  expect(panel(cover)?.skin).toBeDefined();
  expect(panel(await buildPreview(registry, look.key, look))?.positions).toEqual(
    panel(cover)?.positions,
  );
  const changed = { ...initialLook(catalog, species), outfit: look.outfit };
  const other = await buildPreview(registry, species.key, {
    ...changed,
    values: { ...changed.values, height: 2.05, lod: "far" },
  });
  expect(measure(other).triangles).toBeLessThan(measure(cover).triangles);
  expect(panel(other)?.skin).toBeDefined();
  expect(panel(other)?.positions).not.toEqual(panel(cover)?.positions);
  await expect(
    buildPreview(registry, species.key, {
      ...changed,
      outfit: [{ ...piece(preview), provider: "absent" }],
    }),
  ).rejects.toThrow("not installed");
}, 15000);

it("isolates a failed import and excludes incomplete or conflicting shortcuts", async () => {
  const { catalog } = await discoverWardrobe(
    discover({
      "./bodies/gallery.ts": () =>
        Promise.resolve({ default: characters.map((c) => ({ ...c, equipmentDefaults: [] })) }),
    }),
    {
      "./broken/wearables.ts": () => Promise.reject(Error("unavailable")),
      "./ok/wearables.ts": () =>
        Promise.resolve({
          default: [clasp("a", "base"), clasp("b", "base")],
          outfits: [
            { name: "missing", providers: ["a", "other"] },
            { name: "incompatible", providers: ["a", "b"] },
          ],
        }),
    },
  );
  expect(catalog.outfits).toEqual([]);
  expect(catalog.warnings).toHaveLength(3);
  expect(catalog.items.filter(isGarment)).toHaveLength(2);
});

it("keeps starter pieces editable, never hides a conflict and fails closed if the starter pack is missing", async () => {
  const base = () =>
    discover({
      "./bodies/gallery.ts": () =>
        Promise.resolve({
          default: characters.map((c) => ({ ...c, equipmentDefaults: ["liner"] })),
        }),
    });
  const modules = {
    "./gear/wearables.ts": () =>
      Promise.resolve({
        default: [clasp("liner", "base"), clasp("shield", "armor"), clasp("sealed", "armor", true)],
      }),
  };
  const { catalog } = await discoverWardrobe(base(), modules);
  const entries = catalog.items.filter(isGarment);
  const shield = entries.find((c) => c.wearable.id === "shield"),
    sealed = entries.find((c) => c.wearable.id === "sealed");
  if (!shield || !sealed) throw Error("Missing outer item");
  expect(initialLook(catalog, shield).outfit.map((p) => p.provider)).toEqual(["liner", "shield"]);
  expect(initialLook(catalog, sealed).outfit.map((p) => p.provider)).toEqual(["sealed"]);
  const missing = await discoverWardrobe(base(), {
    "./gear/wearables.ts": () => Promise.resolve({ default: [clasp("other", "armor")] }),
  });
  expect(missing.catalog.warnings.length).toBeGreaterThan(0);
  expect(missing.catalog.items.some((c) => c.acceptsEquipment || c.wearable)).toBe(false);
  expect(missing.catalog.items.map((c) => c.key)).toContain("bodies/human");
});
