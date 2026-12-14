import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  checkedValues,
  discover,
  measure,
} from "../../../apps/client/gallery/catalog";

// Same trusted, build-time module entry points as the Models worker.
const packs = import.meta.glob<{ default: readonly GalleryBuilder[] }>([
  "../../../asset-packs/public-space/gallery.ts",
  "../../../asset-packs/transit-fixtures/gallery.ts",
  "../../../asset-packs/utilities/gallery.ts",
  "../../../asset-packs/rural-stock/gallery.ts",
]);

const inventory = {
  "public-space": [
    "fountain",
    "memorial",
    "pergola",
    "street-clock",
    "swing",
    "climbing-frame",
    "sports-goal",
    "basketball-hoop",
  ],
  "transit-fixtures": [
    "stair-hood",
    "platform-edge",
    "fare-gate",
    "ticket-machine",
    "platform-screen",
    "wheel-stop",
    "dock-fender",
    "mooring-cleat",
  ],
  utilities: [
    "drain-grate",
    "access-cover",
    "service-pole",
    "service-cabinet",
    "hydrant",
    "pipe-section",
    "water-stand",
    "condenser",
  ],
  "rural-stock": [
    "greenhouse",
    "hay-bale",
    "stock-trough",
    "horse-jump",
    "trellis",
    "draw-well",
    "wheelbarrow",
    "windpump",
  ],
} as const;

it("discovers each standalone object and renders two editable stock recipes", async () => {
  const { builders, catalog } = await discover(packs);
  expect(catalog.warnings).toEqual([]);
  for (const [pack, ids] of Object.entries(inventory)) {
    const known = catalog.items.filter((c) => c.pack === pack).map((c) => c.id);
    expect(known.sort(), pack).toEqual([...ids].sort());
    for (const id of ids) {
      const key = pack + "/" + id;
      const builder = builders.get(key);
      if (!builder) throw Error("Missing Models card " + key);
      expect(builder.fields.length, key).toBeGreaterThan(4);
      expect(builder.presets.length, key).toBeGreaterThan(1);
      const dir = join("asset-packs", pack, id);
      const readme = readFileSync(join(dir, "README.md"), "utf-8");
      const previews = readdirSync(dir).filter((name) =>
        /\.(?:jpe?g|png|webp)$/iu.test(name),
      );
      expect(previews.length, key).toBeGreaterThan(0);
      expect(
        previews.some((name) => readme.includes(name)),
        key,
      ).toBe(true);
      for (const preset of [builder.presets[0], builder.presets.at(-1)]) {
        if (!preset) throw Error("Missing editable preset " + key);
        const model = await builder.build(
          checkedValues(builder, preset.values),
        );
        expect(
          measure(model).triangles,
          key + "/" + preset.name,
        ).toBeGreaterThan(0);
      }
    }
  }
}, 45_000);
