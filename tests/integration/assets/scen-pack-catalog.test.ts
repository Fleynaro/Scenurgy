import { expect, it } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { checkedValues, discover, measure } from "../../../apps/client/gallery/catalog";

const packs = import.meta.glob<{ default: readonly GalleryBuilder[] }>([
  "../../../asset-packs/routes/gallery.ts",
  "../../../asset-packs/streetscape/gallery.ts",
]);

it("discovers route families and independent streetscape through the regular Models registry", async () => {
  const { builders, catalog } = await discover(packs);
  expect(catalog.warnings).toEqual([]);
  for (const key of [
    "routes/roadway",
    "routes/interchange",
    "routes/bridges",
    "routes/rail",
    "routes/level-crossing",
    "routes/pedestrian",
    "streetscape/fence",
    "streetscape/street-light",
    "streetscape/planter",
    "streetscape/bollard",
    "streetscape/shelter",
    "streetscape/waiting-seats",
    "streetscape/cycle-rack",
    "streetscape/litter-bin",
    "streetscape/direction-post",
    "streetscape/traffic-sign",
    "streetscape/traffic-signal",
  ]) {
    const builder = builders.get(key);
    if (!builder) throw Error("Missing asset " + key);
    expect(builder.fields.length, key).toBeGreaterThan(4);
    expect(builder.presets.length, key).toBeGreaterThan(1);

    // Sample two distinct, fully editable bundles through the same public input
    // checking and measurement path that the Gallery worker uses.
    for (const preset of [builder.presets[0], builder.presets.at(-1)]) {
      if (!preset) throw Error("Missing renderable example " + key);
      const model = await builder.build(checkedValues(builder, preset.values));
      expect(measure(model).triangles, key + "/" + preset.name).toBeGreaterThan(0);
    }
  }
}, 30_000);
