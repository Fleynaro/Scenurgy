import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

const count = (model: GalleryModel) => model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
it.each(["jedi-temple-cargo-case", "jedi-temple-downlight"])(
  "budgets %s by optical tooling, not the shader or damage switch",
  async (id) => {
    const card = cards.find((c) => c.id === id);
    const preset = card?.presets[0];
    if (!card?.geometryQuality || !card.buildGeometry || !preset)
      throw Error("Missing adjustable fitting");
    const extreme = id.endsWith("case")
      ? { caseWidth: 1.1, caseDepth: 1, caseHeight: 0.7, cap: 0.1, inset: 0.35, clasps: 6 }
      : { radius: 0.6, drop: 5, studs: 10 };
    for (const edit of [{}, extreme]) {
      const raw = checkedGalleryValues(card, { ...preset.values, ...edit });
      let previousNear = 0;
      for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
        let previous = Infinity;
        for (const lod of [0, 1, 2]) {
          const dry = await card.buildGeometry({ ...raw, lod }, { geometryQuality });
          const n = count(dry);
          expect(n).toBeLessThan(previous);
          expect(n).toBeLessThan(9500);
          expect(dry.meshes.length).toBeLessThan(10);
          previous = n;
          if (lod === 0) {
            expect(n).toBeGreaterThan(previousNear);
            previousNear = n;
            if (geometryQuality === "standard")
              expect(count(await card.build({ ...raw, lod }))).toEqual(n);
          }
          for (const m of dry.meshes) {
            expect(m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite)).toBe(
              true,
            );
            expect(m.surfaces?.reduce((sum, s) => sum + s.indexCount, 0)).toBe(m.indices.length);
          }
          const live = await card.buildGeometry(
            { ...raw, lod, destructible: true },
            { geometryQuality },
          );
          expect(live.fracture).toBeDefined();
          expect(live.meshes.map((m) => m.indices.length)).toEqual(
            dry.meshes.map((m) => m.indices.length),
          );
          expect(live.mechanisms).toEqual(dry.mechanisms);
          const bytes = dry.meshes.reduce(
            (v, m) =>
              v + m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength,
            0,
          );
          expect(bytes).toBeLessThan(450_000);
          if (id.endsWith("case")) {
            const parts = dry.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? []);
            const lid = dry.mechanisms?.controls.find((c) => c.id === "lid");
            const moving = new Set(lid?.outputs.map((o) => o.part));
            expect(moving).toEqual(
              new Set(parts.filter((p) => p === "case.lid" || p.startsWith("case.lid."))),
            );
            if (lod === 0 && geometryQuality === "ultra") {
              expect(moving.has("case.lid.lining")).toBe(true);
              expect(parts).toContain("case.front.latch0.pin");
              expect(moving.has("case.front.handle")).toBe(false);
            }
          }
        }
      }
    }
  },
);
