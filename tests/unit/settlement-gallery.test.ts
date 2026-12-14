import { describe, expect, it } from "vitest";
import { siteStock, buildCottageShell, buildSiteGeometry } from "@scenurgy/settlement-pack";
import gallery from "@scenurgy/settlement-pack/gallery";
import type { SitePlan } from "@scenurgy/settlement-pack";
import { parseDurableId } from "@scenurgy/contracts";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { checkedValues, measure } from "../../apps/client/gallery/catalog";

function entry(id: string) {
  const card = gallery.find((b) => b.id === id);
  if (!card) throw Error("Missing gallery entry " + id);
  return card;
}
async function example(id: string, index = 0) {
  const card = entry(id),
    preset = card.presets[index];
  if (!preset) throw Error("Missing example " + id);
  return card.build(checkedValues(card, preset.values));
}

describe("settlement gallery", () => {
  it("covers all stock and construction editions with distinct, bounded examples", async () => {
    const expected = [
      ...siteStock.map((s) => "site-" + s.form),
      "site-surface",
      "gable-cottage",
      "hall-shell",
      "hall-stair",
      "crossing-deck",
      "level-pavement",
    ];
    expect(gallery.map((b) => b.id).sort()).toEqual(expected.sort());
    for (const card of gallery) {
      expect(card.presets.length).toBeGreaterThanOrEqual(2);
      const signatures = [];
      for (const preset of card.presets) {
        const m = await card.build(checkedValues(card, preset.values));
        const s = measure(m);
        signatures.push([s.size, s.triangles, s.vertices, m.meshes.map((mesh) => mesh.material)]);
      }
      expect(signatures[0], card.id).not.toEqual(signatures[1]);
    }
  });
  it("preserves the edition triangle counts and its actual welded contact topology", async () => {
    const native = buildCottageShell({
      frame: parseDurableId("gallery:test", ""),
      westMm: 0,
      floorMm: 0,
      centerZmm: 0,
    });
    const view = await example("gable-cottage"),
      contact = await example("gable-cottage", 2);
    expect(view.meshes.map((m) => m.part)).toEqual(native.parts.map((p) => p.id));
    expect(measure(view).triangles).toBe(native.geometry.indices.length / 3);
    expect(measure(contact).vertices).toBe(native.collision.positions.length / 3);
    expect(measure(contact).size).toEqual(measure(view).size);
    expect(() =>
      checkedValues(entry("level-pavement"), { length: 2, width: 2, thickness: 126 }),
    ).toThrow();
  });
  it("rebuilds a partial-height tower with a new finish and accepts exact half-metre paving spans", async () => {
    const tower = entry("site-tower");
    const draft = { ...tower.presets[0]?.values, period: 0.55, floors: 3, seed: 731, scale: 85 };
    const low = await tower.build(checkedValues(tower, draft));
    const high = await tower.build(checkedValues(tower, { ...draft, floors: 7 }));
    const lowSize = measure(low).size;
    const highSize = measure(high).size;
    expect(highSize[0]).toBe(lowSize[0]);
    expect(highSize[1]).toBeGreaterThan(Number(lowSize[1]) + 10);
    const paving = entry("level-pavement");
    const at = { width: 2.5, length: 4.5, thickness: 375 };
    expect(measure(await paving.build(checkedValues(paving, at))).size).toEqual([4.5, 0.375, 2.5]);
    await expect(paving.build({ ...at, thickness: 127 })).rejects.toThrow(
      "exact construction domain",
    );
  });
  it("matches seeded isolated stock to the survey emitter and preserves its colours and faces", async () => {
    const style = { period: 0.18, richness: 0.45, hue: 24 };
    const plan: SitePlan = {
      size: 5,
      cellSize: 4,
      seed: 13,
      style,
      rivers: [],
      lakes: [],
      tiles: Array.from({ length: 25 }, () => ({
        y: 0,
        water: false,
        road: false,
        bridge: false,
        vegetation: 0,
        rock: 0,
        excluded: false,
      })),
      placed: [
        {
          id: "tree",
          form: "tree",
          width: 1,
          depth: 1,
          floors: 1,
          style,
          at: [2, 2],
          y: 0,
          turn: 0,
          support: "land",
          entrance: true,
        },
      ],
    };
    const native = buildSiteGeometry(plan);
    const facets = (model: GalleryModel) =>
      model.meshes
        .flatMap((m) =>
          Array.from(m.indices, (i) =>
            [
              m.part,
              ...m.positions.slice(i * 3, i * 3 + 3),
              ...(m.colors?.slice(i * 4, i * 4 + 4) ?? []),
            ].join("|"),
          ),
        )
        .sort();
    const expected = native.batches
      .flatMap((b) =>
        b.parts
          .filter((p) => p.owner === "tree")
          .flatMap((p) =>
            Array.from(b.indices.subarray(p.firstFace * 3, (p.firstFace + p.faceCount) * 3), (i) =>
              [
                "tree / " + p.part,
                ...b.positions.slice(i * 3, i * 3 + 3),
                ...b.colors.slice(i * 4, i * 4 + 4),
              ].join("|"),
            ),
          ),
      )
      .sort();
    expect(facets(await example("site-tree"))).toEqual(expected);
    expect((await example("site-tree", 1)).meshes.some((m) => m.part.endsWith("needles"))).toBe(
      true,
    );
  });
  it("solves a connected site and a river survey through the same descriptor", async () => {
    const built = await example("site-surface"),
      river = await example("site-surface", 1);
    // Both dry and river cutaways include actual terrain and sidewalls.
    // The inspection context must not add a second plane under their cut edge.
    for (const model of [built, river])
      expect(model.stage).toMatchObject({ profile: "landscape", floor: "none", sky: "none" });
    expect(built.facts?.["Stock instances"]).toBe(2);
    expect(built.facts?.["Road stations"]).toBeGreaterThan(0);
    expect(river.facts?.["Stock instances"]).toBe(0);
    expect(river.meshes.some((m) => m.material === "water")).toBe(true);
    const crossing = await example("site-surface", 2);
    expect(crossing.meshes.some((m) => m.part === "bridge-rail")).toBe(true);
    expect(crossing.facts?.["Stock instances"]).toBe(2);
  });
});
