import { describe, expect, it } from "vitest";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { discover, measure } from "../../../apps/client/gallery/catalog";
import { stageFor } from "../../../apps/client/gallery/rendering/quality";

describe("All Star Wars interiors through one Models catalog", () => {
  it("uses the established keys without duplicate hull registrations", async () => {
    const { catalog } = await discover({
      "/asset-packs/star-wars/gallery.ts": async () => ({ default: cards }),
    });
    expect(catalog.warnings).toEqual([]);
    const ids = catalog.items.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => id === "venator")).toHaveLength(1);
    expect(ids).toEqual(
      expect.arrayContaining([
        "jedi-archives",
        "jedi-temple-window-gallery",
        "death-star-flight-bay",
        "venator-layout",
        "venator-command-bridge",
      ]),
    );
  });

  it.each(["jedi-archives", "death-star-flight-bay", "venator-command-bridge", "venator-layout"])(
    "constructs actual modular geometry from the registered %s builder and admits a scene",
    async (id) => {
      const row = cards.find((card) => card.id === id);
      const preset = row?.presets[0];
      if (!row || !preset) throw Error("Missing registered builder: " + id);
      const result = await row.build(checkedGalleryValues(row, preset.values));
      expect(measure(result).triangles).toBeGreaterThan(100);
      expect(stageFor(result, row)).toHaveProperty("profile");
    },
  );

  it("keeps the previous Venator settings migratable without enabling interiors by default", async () => {
    const row: GalleryBuilder | undefined = cards.find((card) => card.id === "venator");
    const preset = row?.presets[0];
    const previous = row?.previousSettings?.[0];
    if (!row || !preset || !previous) throw Error("Missing Venator settings migration");
    expect(previous.fields.some((f) => f.key === "includeInteriors")).toBe(false);
    expect(checkedGalleryValues(row, preset.values).includeInteriors).toBe(false);
    expect(stageFor(await row.build(checkedGalleryValues(row, preset.values)), row).profile).toBe(
      "orbit",
    );
  });
});
