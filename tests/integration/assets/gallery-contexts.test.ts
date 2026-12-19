import { parseLocalId } from "@scenurgy/contracts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  galleryPracticals,
  type GalleryMesh,
  type GalleryBuilder,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import lamps from "@scenurgy/indoor-props-pack/gallery";
import levels from "@scenurgy/levels-pack/gallery";
import { discover } from "../../../apps/client/gallery/catalog";
import { admittedStage } from "../../../apps/client/gallery/rendering/quality";
import { initialLook } from "../../../apps/client/gallery/wardrobe";
import { discoverWardrobe, buildPreview } from "../../../apps/client/gallery/wardrobe-registry";

/** @param cards - Actual installed Models implementations.
 * @param id - Requested card, without the pack namespace.
 * @param values - Sparse overrides. @param preset - Zero-based editable example.
 * @returns The same model as opening that card with the selected control values. */
async function show(
  cards: readonly GalleryBuilder[],
  id: string,
  values: GalleryValues = {},
  preset = 0,
) {
  const card = cards.find((c) => c.id === id),
    example = card?.presets[preset];
  if (!card || !example) throw Error("Missing card/example " + id);
  return card.build({ ...example.values, ...values });
}

describe("Bounded live practicals, independent of presentation geometry", () => {
  // The first vertex is deliberately unused and the panel with most indices
  // is farthest from both observers. Neither should pull the near light away.
  const emitter: GalleryMesh = {
    material: "fixture",
    part: "lamp",
    color: [1, 0.5, 0.25],
    emission: 1,
    positions: new Float32Array([
      500, 500, 500, 0, 0, 0, 2, 0, 0, 0, 2, 0, 10, 0, 0, 12, 0, 0, 10, 2, 0,
    ]),
    indices: new Uint16Array([1, 2, 3, 4, 5, 6, 5, 6, 4]),
    surfaces: [
      { slot: parseLocalId("a", "/fixture/a"), part: "a", firstIndex: 0, indexCount: 3 },
      { slot: parseLocalId("b", "/fixture/b"), part: "b", firstIndex: 3, indexCount: 6 },
    ],
  };
  it("uses surviving indexed bounds, de-duplicates a shared fixture and ignores unrelated LEDs", () => {
    const body = {
      meshes: [{ ...emitter, material: "button" }, { ...emitter, background: true }, emitter],
    };
    const one = galleryPracticals(body, "fixture", 2, [
      [0.9, 0, 0],
      [1.1, 3, 0],
    ]);
    expect(one).toEqual([{ at: [1, 1, 0], color: 0xff8040, range: 5.6, intensity: 3.2 }]);
    expect(
      galleryPracticals(body, "fixture", 2, [
        [10, 1, 0],
        [1, 1, 0],
      ]).map((l) => l.at),
    ).toEqual([
      [11, 1, 0],
      [1, 1, 0],
    ]);
    expect(galleryPracticals(body, "fixture", 2)[0]?.at).toEqual([6, 1, 0]);
    expect(galleryPracticals({ meshes: [{ ...emitter, emission: 0 }] }, "fixture", 2)).toEqual([]);
  });
  it("does not silently turn bad optical data into a light at the origin", () => {
    expect(() => galleryPracticals({ meshes: [emitter] }, "fixture", NaN)).toThrow();
    expect(() => galleryPracticals({ meshes: [emitter] }, "fixture", 1, [[NaN, 0, 0]])).toThrow();
    for (const emission of [NaN, Infinity, -1])
      expect(() =>
        galleryPracticals({ meshes: [{ ...emitter, emission }] }, "fixture", 1),
      ).toThrow();
    expect(() =>
      galleryPracticals(
        { meshes: [{ ...emitter, indices: new Uint16Array([1, 2, 600]) }] },
        "fixture",
        1,
      ),
    ).toThrow();
    expect(() =>
      galleryPracticals(
        {
          meshes: [
            {
              ...emitter,
              surfaces: [
                { slot: parseLocalId("a", "/fixture/a"), part: "a", firstIndex: 2, indexCount: 12 },
              ],
            },
          ],
        },
        "fixture",
        1,
        [[0, 0, 0]],
      ),
    ).toThrow();
  });
  it("keeps the authored weave near-only and rigid finishes off the signed native path", async () => {
    const { articles } = await import("@scenurgy/indoor-props-pack/technical");
    for (const id of ["hammer", "radio"]) {
      const provider = articles.find((p) => p.id === id);
      if (!provider) throw Error("Missing " + id);
      const near = await show(lamps, id, { lod: 0 });
      const far = await show(lamps, id, { lod: 2 });
      if (id === "radio")
        expect(near.meshes.find((m) => m.material === "fabric")?.detail?.kind).toBe("weave");
      else
        for (const view of [near, far])
          expect(view.meshes.find((m) => m.material === "wood")?.stock).toBe("timber");
      expect(
        near.meshes.filter((m) => m.material === "steel").every((m) => m.detail === undefined),
      ).toBe(true);
      expect(far.meshes.every((m) => m.detail === undefined)).toBe(true);
      expect(provider.buildNative({}, 0).meshes.every((m) => !m.detail && !m.stock)).toBe(true);
    }
  });
  it("does not put a tabletop under wall and ceiling lights, regardless of power", async () => {
    for (const brightness of [0, 1]) {
      const pendant = await show(lamps, "pendant-light", { brightness }),
        sconce = await show(lamps, "wall-sconce", { brightness }),
        floor = await show(lamps, "desk-lamp", { brightness });
      expect(pendant.stage?.floor).toBe("none");
      expect(pendant.stage?.elevation).toBeLessThan(0);
      expect(sconce.stage?.floor).toBe("none");
      expect(floor.stage?.floor).toBe("matte");
      expect(floor.stage?.elevation).toBeUndefined();
    }
  });
  it("tracks actual fixture switches and inverse-square scaling, never a decorative appliance display", async () => {
    const cards = lamps.filter((c) => c.fields.some((f) => f.key === "brightness"));
    expect(cards.length).toBeGreaterThan(5);
    for (const { id } of cards) {
      const on = await show(lamps, id, { brightness: 0.85, size: 1 }),
        off = await show(lamps, id, { brightness: 0, size: 1 }),
        large = await show(lamps, id, { brightness: 0.85, size: 2 });
      const bulb = admittedStage(on.stage)?.lights?.[0],
        other = admittedStage(large.stage)?.lights?.[0];
      if (!bulb || !other) throw Error("No live light on " + id);
      expect(off.stage?.lights ?? []).toEqual([]);
      expect(other.intensity).toBeCloseTo(4 * bulb.intensity);
      expect(other.range).toBeCloseTo(2 * bulb.range);
      for (const i of [0, 1, 2] as const) expect(other.at[i]).toBeCloseTo(2 * bulb.at[i]);
    }
    expect((await show(lamps, "laptop")).stage?.lights).toBeUndefined();
  });
});
describe("Levels shell context", () => {
  it("follows signed rise, does not put an observer behind a closed leaf or inside a cutaway", async () => {
    const above = await show(levels, "stairs", { cut: 1 }),
      below = await show(levels, "stairs", { cut: 1 }, 1),
      closed = await show(levels, "gate", { cut: 1 }),
      cut = await show(levels, "stairs", { cut: 0.5 });
    const up = admittedStage(above.stage)?.camera,
      down = admittedStage(below.stage)?.camera,
      gate = admittedStage(closed.stage)?.camera;
    if (!up || !down || !gate) throw Error("Invalid inspection view");
    expect(up[4]).toBeGreaterThan(up[1]);
    expect(down[4]).toBeLessThan(down[1]);
    expect(gate[0]).toBeLessThan(gate[3]);
    expect(cut.stage?.camera).toBeUndefined();
    expect(cut.stage?.floor).toBe("none");
    expect(cut.stage?.lights).toEqual([]);
  });
  it("keeps mineral stock when geometry coarsens without a competing near-only grain pass", async () => {
    for (const lod of [0, 1, 2]) {
      const model = await show(levels, "corridor", { lod, cut: 1 }, 5);
      const mineral = model.meshes.filter(
        (m) => m.material === "levels:basalt" || m.material === "levels:calcite",
      );
      expect(mineral).toHaveLength(2);
      expect(mineral.every((m) => m.stock === "stone" && !m.detail && !m.surfaceMap)).toBe(true);
      expect(model.meshes.find((m) => m.material === "levels:deck")?.stock).toBe("stone");
    }
  });
  it("derives spill after cutting and retains no phantom illumination in unpowered stock", async () => {
    const lit = await show(levels, "corridor", { cut: 1 }),
      dark = await show(levels, "corridor", { cut: 1, glow: 0 });
    expect(lit.stage?.lights?.length).toBe(2);
    expect(dark.stage?.lights).toEqual([]);
    expect(lit.stage?.profile).toBe("interior");
    expect((await show(levels, "chamber", { cut: 1 }, 4)).stage?.sky).toBe("day");
  });
});

it("covers all registered indoor, level and outfit cards with reproducible HD plans and shared stages", async () => {
  const registry = await discoverWardrobe(
    discover({
      "asset-packs/furniture/gallery.ts": () => import("@scenurgy/furniture-pack/gallery"),
      "asset-packs/indoor-props/gallery.ts": () => import("@scenurgy/indoor-props-pack/gallery"),
      "asset-packs/characters/gallery.ts": () => import("@scenurgy/characters-deprecated-pack/gallery"),
      "asset-packs/levels/gallery.ts": () => import("@scenurgy/levels-pack/gallery"),
    }),
    {
      "asset-packs/characters/wearables.ts": () => import("@scenurgy/characters-deprecated-pack/wearables"),
      "asset-packs/wardrobe/wearables.ts": () => import("@scenurgy/wardrobe-deprecated-pack/wearables"),
      "asset-packs/star-wars/wearables.ts": () => import("@scenurgy/star-wars-pack/wearables"),
    },
  );
  expect(registry.catalog.warnings).toEqual([]);
  const keys = new Set<string>();
  for (const pack of new Set(registry.catalog.items.map((c) => c.pack))) {
    // Equipment is a projection on the installed body, not another raw ship card.
    const path = pack === "star-wars" ? "star-wars/equipment" : pack;
    const plan = JSON.parse(
      readFileSync("asset-packs/" + path + "/context-review.json", "utf8"),
    ) as { frames: { pack: string; model: string; quality: string; file: string }[] };
    const files = new Set<string>();
    for (const frame of plan.frames) {
      expect(frame.pack).toBe(pack);
      expect(frame.quality).toBe("hd");
      expect(files.has(frame.file)).toBe(false);
      files.add(frame.file);
      keys.add(pack + "/" + frame.model);
    }
  }
  expect([...keys].sort()).toEqual(registry.catalog.items.map((c) => c.key).sort());
  // Composite both a wearer and an attachment from another pack. Full
  // per-geometry suites live with each builder, not in this indexing check.
  for (const key of [
    "furniture/sofa",
    "furniture/spindle-chair",
    "characters/human",
    "wardrobe/wear-wardrobe-backpack",
    "star-wars/wear-star-wars-patrol-helmet",
  ]) {
    const card = registry.catalog.items.find((c) => c.key === key);
    if (!card) throw Error("Missing " + key);
    const look = initialLook(registry.catalog, card, 0);
    const model = await buildPreview(registry, look.key, look);
    expect(admittedStage(model.stage)).toMatchObject({ profile: "deck", floor: "matte" });
    if (key.includes("wear-")) expect(model.rig).toBeDefined();
  }
}, 30000);
