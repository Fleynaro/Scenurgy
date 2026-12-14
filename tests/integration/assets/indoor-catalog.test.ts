import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { effectiveStock } from "../../../apps/client/gallery/rendering/physical-surface";
import { discover, measure } from "../../../apps/client/gallery/catalog";

const root = join(process.cwd(), "asset-packs");
const loaders = import.meta.glob<{ default: readonly GalleryBuilder[] }>([
  "../../../asset-packs/furniture/gallery.ts",
  "../../../asset-packs/indoor-props/gallery.ts",
]);

/** Collect documented object leaves, not helper modules or example overrides. */
function documentedObjects(pack: string) {
  return readdirSync(join(root, pack), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((category) => {
      const directory = join(root, pack, category.name);
      return readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(directory, entry.name));
    })
    .filter((directory) => readdirSync(directory).includes("index.ts"));
}

it("discovers every distinct indoor builder and its real documented render", async () => {
  const { builders, catalog } = await discover(loaders);
  expect(catalog.warnings).toEqual([]);
  expect(builders.size).toBe(150);
  for (const [pack, count] of [
    ["furniture", 50],
    ["indoor-props", 100],
  ] as const) {
    expect(catalog.items.filter((entry) => entry.pack === pack)).toHaveLength(count);
    const documented = documentedObjects(pack);
    expect(documented).toHaveLength(count);
    for (const directory of documented) {
      const readme = readFileSync(join(directory, "README.md"), "utf8");
      const files = readdirSync(directory).filter((name) => /\.(?:jpe?g|png|webp)$/iu.test(name));
      // The original budget is for selectable design examples. HD inspection
      // and same-instance runtime comparisons are separate acceptance evidence,
      // never substitutes for the required one or two baseline previews.
      const runtime = files.filter((name) => /^runtime-[a-z0-9-]+\.jpg$/u.test(name));
      const previews = files.filter((name) => name !== "context.jpg" && !runtime.includes(name));
      expect(previews.length, directory).toBeGreaterThanOrEqual(1);
      expect(previews.length, directory).toBeLessThanOrEqual(2);
      expect(files, directory).toContain("context.jpg");
      expect(runtime.length, directory).toBeLessThanOrEqual(1);
      if (runtime.length) expect(readme, directory).toContain("## Runtime ");
      for (const file of files) {
        expect(readme, directory).toContain(file);
        expect(readFileSync(join(directory, file)).byteLength, directory).toBeGreaterThan(1024);
      }
    }
  }
  for (const [key, provider] of builders) {
    expect(provider.fields.length, key).toBeGreaterThan(3);
    expect(provider.presets.length, key).toBeGreaterThan(1);
    const first = provider.presets[0];
    if (!first) throw Error("Missing editable example for " + key);
    const model = await provider.build(first.values);
    expect(measure(model).triangles, key).toBeGreaterThan(0);
    // A scene preset, global anisotropy or an inspection JPEG is not
    // material coverage. Inspect a real, indexed, quality-aware surface.
    expect(
      model.meshes.some(
        (m) =>
          m.indices.length > 0 &&
          (effectiveStock(m) || (m.detail?.kind === "weave" && m.detail.strength > 0)),
      ),
      key,
    ).toBe(true);
    for (const m of model.meshes)
      if (m.stock) {
        expect(m.detail, key).toBeUndefined();
        expect(m.surfaceMap, key).toBeUndefined();
        expect(m.emission ?? 0, key).toBe(0);
      }
  }
}, 30_000);

it("selects actual finish processes, not a shader per object or style", async () => {
  const { builders } = await discover(loaders);
  const inspect = async (key: string, edits: Record<string, number> = {}) => {
    const b = builders.get(key);
    if (!b) throw Error("Missing " + key);
    const { meshes } = await b.build({ ...b.presets[0]?.values, ...edits });
    return Object.fromEntries(meshes.map((m) => [m.material, m]));
  };
  const kettle = await inspect("indoor-props/kettle");
  expect(kettle.enamel?.stock).toBe("enamel");
  expect(kettle.edge?.stock).toBe("metal");
  expect(kettle.handle?.stock).toBe("timber");
  expect(kettle.glass?.opacity).toBeLessThan(1);
  expect(kettle.glass?.stock).toBe("glass");
  const glossy = await inspect("indoor-props/kettle", { polish: 100, wear: 0 });
  const worn = await inspect("indoor-props/kettle", { polish: 0, wear: 100 });
  expect(glossy.enamel?.stockStrength).toBeCloseTo(0.28);
  expect(worn.enamel?.stockStrength).toBeCloseTo(1);
  const sponge = await inspect("indoor-props/bath-sponge");
  expect(sponge.foam?.stock).toBe("foam");
  expect(sponge.cord?.detail?.kind).toBe("weave");
  const tool = await inspect("indoor-props/hammer", { metallic: 0.49 });
  expect(tool.shell?.stock).toBe("polymer");
  expect(tool.rubber?.stock).toBe("rubber");
  expect((await inspect("indoor-props/hammer", { metallic: 0.5 })).shell?.stock).toBe("metal");
  for (const texture of [0, 0.35, 1]) {
    const chair = await inspect("furniture/armchair", { texture });
    const stock = chair["furniture:finish.wood"];
    if (!stock) throw Error("Missing veneer");
    expect(stock.stockStrength).toBe(texture);
    expect(effectiveStock(stock)).toBe(texture === 0 ? undefined : "upright");
    expect(chair["furniture:finish.inset"]?.stock).toBe("timber");
    expect(chair["furniture:finish.fabric"]?.detail?.strength).toBe(texture);
    expect(chair["furniture:finish.metal"]?.stock).toBe("metal");
  }
});
