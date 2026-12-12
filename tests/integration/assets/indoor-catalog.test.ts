import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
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
      expect(files.length, directory).toBeGreaterThanOrEqual(1);
      expect(files.length, directory).toBeLessThanOrEqual(2);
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
    expect(measure(await provider.build(first.values)).triangles, key).toBeGreaterThan(0);
  }
}, 30_000);
