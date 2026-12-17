import { expect, it } from "vitest";
import { mesh } from "@scenurgy/buildings-pack/houses/mesh";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import cards from "../../../asset-packs/russia/brezhnevka/gallery";
import { decodeBrezhnevka as decode } from "../../../asset-packs/russia/brezhnevka/parameters";
import { surveyBrezhnevka as survey } from "../../../asset-packs/russia/brezhnevka/survey";

const stair = /^section\d+\.front\.core\.floor\d+\./;
const fst = "section1.front.core.floor2";
const lods = ["near", "mid", "far"];
const count = (model: GalleryModel) => model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);

// Orthogonal ray in +Z-facing aperture space. Find the first opaque or glass
// triangle the eye can hit, not the nominal group center or its bounding box.
function frontHit(d: ReturnType<typeof survey>["d"], x: number, y: number) {
  let nearest: { slot: string; z: number } | undefined;
  for (const draw of mesh(d)) {
    const { indices, positions, surfaces } = draw;
    for (const range of surfaces) {
      const end = range.firstIndex + range.indexCount;
      for (let k = range.firstIndex; k < end; k += 3) {
        const a = 3 * Number(indices[k]),
          b = 3 * Number(indices[k + 1]),
          c = 3 * Number(indices[k + 2]);
        const ax = Number(positions[a]),
          ay = Number(positions[a + 1]);
        const bx = Number(positions[b]),
          by = Number(positions[b + 1]);
        const cx = Number(positions[c]),
          cy = Number(positions[c + 1]);
        const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(det) < 1e-10) continue;
        const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det;
        const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const z =
          (1 - u - v) * Number(positions[a + 2]) +
          u * Number(positions[b + 2]) +
          v * Number(positions[c + 2]);
        if (!nearest || z > nearest.z) nearest = { slot: range.slot, z };
      }
    }
  }
  return nearest;
}

it("rays reach both glass panes separately behind solid masonry; a single opening is not split by a pane mask", () => {
  for (const fx of [
    {
      depth: 10,
      coreStep: -1.2,
      coreWidth: 2.7,
      stairSill: -0.19,
      stairLight: 0.91,
      reveal: 0.225,
      annexDepth: 0,
    },
    {
      depth: 17,
      coreStep: 1.35,
      coreWidth: 2.7,
      stairSill: 0.64,
      stairLight: 1.98,
      reveal: 0.065,
      annexDepth: 2.7,
    },
  ]) {
    const p = decode({
      ...fx,
      sections: 1,
      bays: 1,
      floors: 7,
      coreStripe: 0.35,
      jointWidth: 0.1,
      finish: "concrete",
    });
    const outside = p.depth / 2 + p.coreStep;
    const floor = p.plinth + p.storeyHeight;
    for (const level of [0, 1, 2]) {
      const split = survey({ ...p, stairWindowOrder: "split" }, 80, level).d;
      const single = survey({ ...p, stairWindowOrder: "single" }, 80, level).d;
      const lights = split.shapes.filter((s) => s.id.startsWith(fst) && s.type === "WindowPane");
      expect(lights).toHaveLength(2);
      for (const light of lights) {
        const hit = frontHit(split, light.center[0] + 0.01, light.center[1] - 0.07);
        expect(hit?.slot).toBe(light.id + ".glass");
        expect(hit?.z).toBeCloseTo(outside + (level ? 0.012 : -p.reveal - 0.079), 4);
        expect(frontHit(single, light.center[0] + 0.01, light.center[1] - 0.07)?.slot).toBe(
          fst + ".window.pane.glass",
        );
      }
      const light = lights[0];
      if (!light) throw Error("Missing required split pane");
      expect(frontHit(split, 0.008, light.center[1] - 0.07)?.slot).toBe(fst + ".pier.plaster");
      expect(frontHit(single, 0.008, light.center[1] - 0.07)?.slot).toBe(
        fst + ".window.pane.glass",
      );
      for (const sill of split.shapes.filter(
        (s) => s.id.startsWith(fst) && s.type === "WindowSill",
      )) {
        expect(sill.center[1] - sill.size[1] / 2).toBeGreaterThan(
          floor + (level < 2 ? p.jointWidth / 2 : 0),
        );
        expect(Math.abs(sill.center[0]) + sill.size[0] / 2).toBeLessThan(
          p.coreWidth / 2 - p.coreStripe,
        );
      }
    }
  }
});

it("changes only the stairs; reservations, bearings, entrance articulation and apartment geometry are not resampled", () => {
  const layouts = [
    { sections: 1, bays: 1, floors: 4, coreStep: -0.55 },
    { sections: 3, bays: 2, floors: 12, annexDepth: 2.8, stagger: 2.2, endLights: 2 },
  ];
  for (const pins of layouts)
    for (const level of [0, 1, 2]) {
      const p = decode({ ...pins, stairWindowOrder: "legacy" });
      const base = survey(p, 18, level, true);
      for (const stairWindowOrder of ["single", "split", "auto"] as const) {
        const live = survey({ ...p, stairWindowOrder }, 18, level, true);
        expect(live.d.shapes.filter((s) => !stair.test(s.id))).toEqual(
          base.d.shapes.filter((s) => !stair.test(s.id)),
        );
        expect(live.d.galleryControls).toEqual(base.d.galleryControls);
        expect(live.bearings).toEqual(base.bearings);
        expect(live.entries).toEqual(base.entries);
        expect(live.area).toBe(base.area);
      }
    }
});

it("weights variation by stock, and charges bounded real triangles without an extra draw on standard paired recipes", async () => {
  const card = cards[0];
  if (!card) throw Error("Missing installed Brezhnevka");
  const opts = { sections: 2, bays: 3, floors: 9 };
  const votes = (finish: "brick" | "concrete") =>
    Array.from({ length: 40 }, (_, i) =>
      survey(decode({ ...opts, finish }), 10 + i, 2).d.shapes.some((s) => s.id === fst + ".pier"),
    ).filter(Boolean).length;
  const brick = votes("brick"),
    panel = votes("concrete");
  expect(panel).toBeGreaterThan(0);
  expect(brick).toBeLessThan(40);
  expect(brick).toBeGreaterThan(panel + 10);
  const steps = opts.sections * (opts.floors - 1);
  for (const [level, lod] of lods.entries()) {
    const pins = { ...card.presets[0]?.values, ...opts, seed: 136, lod };
    const base = await card.build({ ...pins, stairWindowOrder: "legacy" });
    for (const mode of ["single", "split"]) {
      const live = await card.build({ ...pins, stairWindowOrder: mode });
      const budget = mode === "single" ? [0, 12, 0] : [60, 34, 10];
      expect(count(live) - count(base)).toBeLessThanOrEqual(steps * Number(budget[level]));
      expect(live.meshes.length).toBe(base.meshes.length);
      expect(live.mechanisms).toEqual(base.mechanisms);
      const panes = live.meshes
        .flatMap((m) => m.surfaces ?? [])
        .filter((s) => stair.test(s.part) && s.partType === "russia:WindowPane");
      expect(panes).toHaveLength(steps * (mode === "split" ? 2 : 1));
      expect(new Set(panes.map((p) => p.windowOpening)).size).toBe(panes.length);
    }
  }
});
