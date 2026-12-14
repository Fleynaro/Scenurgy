import { describe, expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  buildExpressTurbolift,
  expressTurboliftGallery,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolift-shaft";
import { turboliftGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolifts";
import { shipLayoutGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/ship-layout";

function surveyCar(preview: GalleryModel, seats: ReadonlySet<string>) {
  const bounds = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ] as [[number, number, number], [number, number, number]];
  for (const draw of preview.meshes)
    for (const range of draw.surfaces ?? []) {
      if (!seats.has(range.part)) continue;
      for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++) {
        const at = (draw.indices[j] ?? NaN) * 3;
        for (const axis of [0, 1, 2] as const) {
          const v = draw.positions[at + axis] ?? NaN;
          bounds[0][axis] = Math.min(bounds[0][axis], v);
          bounds[1][axis] = Math.max(bounds[1][axis], v);
        }
      }
    }
  return bounds;
}

describe("retained sealed express turbolift", () => {
  it.each([0, 1, 2] as const)(
    "lands the exact installed car on each deck at LOD %i",
    async (lod) => {
      const raw = {
        ...expressTurboliftGallery.presets[0]?.values,
        lod,
        bays: 3,
        dockedBay: 2,
        deckRise: 38,
        dockedOpen: false,
        legends: false, // Decorative lettering references the initial floor only.
      };
      const [bottom, top] = await Promise.all([
        expressTurboliftGallery.build({ ...raw, dockedLevel: 1 }),
        expressTurboliftGallery.build({ ...raw, dockedLevel: 2 }),
      ]);
      const a = bottom.mechanisms?.controls[0];
      const b = top.mechanisms?.controls[0];
      if (!a || !b) throw Error("Missing retained car travel");
      expect(a.path).toEqual(["well-2"]);
      expect(a.initial).toBe(0);
      expect(b.initial).toBe(1);
      expect(a.stops?.map(({ id }) => id)).toEqual(["lower", "upper"]);
      expect(a.outputs).toHaveLength(b.outputs.length);
      for (const receipt of [a, b]) {
        expect(receipt.outputs.length).toBeGreaterThan(15);
        expect(receipt.outputs.every((o) => o.kind === "translate" && o.delta[1] === 38)).toBe(
          true,
        );
      }
      const x = surveyCar(bottom, new Set(a.outputs.map((o) => o.part)));
      const y = surveyCar(top, new Set(b.outputs.map((o) => o.part)));
      for (const side of [0, 1] as const) {
        expect(y[side][0]).toBeCloseTo(x[side][0], 5);
        expect(y[side][1] - x[side][1]).toBeCloseTo(38, 4);
        expect(y[side][2]).toBeCloseTo(x[side][2], 5);
      }
      const native = await buildExpressTurbolift(lod, { ...raw, dockedLevel: 1 });
      expect(native.bays.every((bay) => !bay.open)).toBe(true);
      // Reject any misclassification of a structural landing or continuous
      // guide as part of the mobile cabin.
      expect(a.outputs.some((o) => !o.part.includes(".car"))).toBe(false);
    },
  );

  it("cannot launch without a car or through an unsealed station", async () => {
    const raw = { ...expressTurboliftGallery.presets[0]?.values, lod: 2 };
    expect(
      (await expressTurboliftGallery.build({ ...raw, dockedOpen: false, dockedBay: 0 })).mechanisms,
    ).toBeUndefined();
    expect(
      (await expressTurboliftGallery.build({ ...raw, dockedOpen: true, dockedBay: 1 })).mechanisms,
    ).toBeUndefined();
  });

  it("does not couple ship hatches and the seated express car", async () => {
    const raw = {
      ...shipLayoutGallery.presets[0]?.values,
      lod: 2,
      dockedOpen: false,
      dockedLevel: 2,
      cutaway: true,
      podPairs: 1,
    };
    const result = await shipLayoutGallery.build(raw);
    const controls = result.mechanisms?.controls ?? [];
    const car = controls.find((x) => x.id === "travel");
    expect(car?.path).toEqual(["shaft", "well-2"]);
    expect(car?.initial).toBe(1);
    expect(car?.outputs.every((o) => o.part.startsWith("shaft."))).toBe(true);
    expect(controls.filter((c) => c.id === "hatch").every((c) => c.path?.[0] === "pods")).toBe(
      true,
    );
  });
});

it.each([0, 1, 2] as const)("keeps three sealed measured service stops at LOD %i", async (lod) => {
  const card = turboliftGallery.find(({ id }) => id === "invisible-hand-turbolift-shaft");
  const preset = card?.presets.find(({ name }) => name === "Sealed three-stop travel");
  if (!card || !preset) throw Error("Missing installed service shaft");
  const raw = { ...preset.values, lod, deckRise: 11.3, dockedBay: 1, bays: 2, legends: false };
  const models = await Promise.all(
    [1, 2, 3].map((dockedLevel) => card.build({ ...raw, dockedLevel })),
  );
  const samples = models.map((view, deck) => {
    const ctl = view.mechanisms?.controls[0];
    if (!ctl) throw Error("Missing sealed service lift control");
    expect(ctl.path).toEqual(["well-1"]);
    expect(ctl.initial).toBe(deck * 0.5);
    expect(ctl.stops?.map(({ id, value }) => [id, value])).toEqual([
      ["lower", 0],
      ["deck-2", 0.5],
      ["upper", 1],
    ]);
    return surveyCar(view, new Set(ctl.outputs.map(({ part }) => part)));
  });
  expect((samples[1]?.[0][1] ?? NaN) - (samples[0]?.[0][1] ?? NaN)).toBeCloseTo(11.3, 4);
  expect((samples[2]?.[1][1] ?? NaN) - (samples[1]?.[1][1] ?? NaN)).toBeCloseTo(11.3, 4);
  expect((await card.build({ ...raw, dockedOpen: true })).mechanisms).toBeUndefined();
});
