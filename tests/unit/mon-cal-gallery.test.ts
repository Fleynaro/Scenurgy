import { isDeepStrictEqual } from "node:util";
import { GallerySurfaceMapBudget } from "../../packages/asset-sdk/gallery-surface-map";
import { expect, it } from "vitest";
import { mc80Gallery } from "@scenurgy/star-wars-pack/spacecraft/mc80";

it("preserves the exact visible opening when disabling only its glow", async () => {
  const cards = [mc80Gallery];
  expect(cards.map((x) => x.id)).toEqual(["mc80"]);
  for (const card of cards) {
    const stock = card.presets[0]?.values;
    if (!stock) throw Error("MC80 is missing its stock preset");
    for (const lod of ["near", "mid", "far"]) {
      const on = await card.build({ ...stock, lod });
      const off = await card.build({ ...stock, lod, field: false });
      const draw = on.meshes.find((x) => x.part === "bay-field");
      expect(draw).toMatchObject({
        material: "star-wars:mc80.field",
        opacity: 0.39,
        emission: 1.13,
      });
      expect(on.meshes.find((x) => x.part === "main")).toMatchObject({
        material: "star-wars:mc80.paint",
        stock: "enamel",
      });
      expect(on.meshes.find((x) => x.part === "bay")).toMatchObject({
        material: "star-wars:mc80.hangar",
        stock: "enamel",
      });
      expect(
        on.meshes.every((x) => x.color.every((c) => Number.isFinite(c) && c >= 0 && c <= 1)),
      ).toBe(true);
      expect(
        isDeepStrictEqual(
          on.meshes.filter((x) => x.part !== "bay-field" && x.part !== "bay-rim"),
          off.meshes,
        ),
      ).toBe(true);
      expect(off.meshes.some((x) => x.part === "bay")).toBe(true);
      expect(on.meshes.some((x) => x.part === "bay-rim" && (x.emission ?? 0) > 1)).toBe(true);
      expect(off.meshes.some((x) => x.part === "bay-rim")).toBe(false);
      expect(off.meshes.some((x) => x.material === "star-wars:mc80.engine")).toBe(true);
      expect(on.facts).toEqual(off.facts);
    }
  }
});

it("keeps a resolution-limited seeded UV atlas on distant opaque hulls and changes geometric and material quality independently", async () => {
  const v = mc80Gallery.presets[0]?.values;
  if (!v) throw Error("MC80 is missing its stock preset");
  if (!mc80Gallery.buildInspection) throw Error("MC80 is missing its material inspection path");
  const near = await mc80Gallery.buildInspection(v, "hd", { geometryQuality: "standard" });
  const dense = await mc80Gallery.buildInspection(v, "hd", { geometryQuality: "ultra" });
  const eco = await mc80Gallery.buildInspection(v, "eco", { geometryQuality: "standard" });
  const far = await mc80Gallery.buildInspection({ ...v, lod: "far" }, "hd", {
    geometryQuality: "ultra",
  });
  const alternate = await mc80Gallery.buildInspection({ ...v, finishSeed: 1991 }, "hd");
  const map = (x: typeof near) =>
    x.meshes.find((m) => m.material === "star-wars:mc80.paint")?.surfaceMap;
  const tris = (x: typeof near) => x.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  const a = map(near),
    b = map(alternate);
  expect(a?.width).toBe(1024);
  const budget = new GallerySurfaceMapBudget();
  expect(
    near.meshes.reduce((n, m) => n + budget.bytes(m.surfaceMap, m.positions.length / 3), 0),
  ).toBeGreaterThan(1024 * 1024);
  expect(a?.repeatV).toBe(true);
  expect(a?.rgba.slice(400, 600)).not.toEqual(b?.rgba.slice(400, 600));
  expect(a?.grain).toBeGreaterThan(0);
  expect(map(dense)?.rgba.slice(400, 600)).toEqual(a?.rgba.slice(400, 600));
  expect(tris(dense)).toBeGreaterThan(tris(near));
  expect(tris(eco)).toBe(tris(near));
  expect(map(eco)).toBeUndefined();
  expect(map(far)?.width).toBe(128);
  expect(tris(far)).toBeLessThan(tris(near));
});
