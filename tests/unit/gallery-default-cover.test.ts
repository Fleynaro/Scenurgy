import { describe, expect, it } from "vitest";
import {
  galleryPresetValues,
  parseDefaultCovers,
  resolveDefaultCover,
} from "../../apps/client/gallery/default-preview-catalog";

const card = {
  key: "wardrobe/jacket",
  title: "Work jacket",
  name: "Work jacket",
  heavy: true,
  presets: [{ name: "Plain", description: "", values: { thickness: 1.1, hood: false } }],
} as const;
const row = {
  key: card.key,
  title: card.name,
  preset: card.presets[0].name,
  presetValues: galleryPresetValues(card),
  image: "wardrobe--jacket.png",
  body: "characters/human",
};
const sources = { [row.image]: "/assets/a-verified-jacket-url.png" };
const manifest = { format: 1, kind: "cpu-gallery-cover", cards: [row] };

describe("offline previews for installed manual builders", () => {
  it("only resolves pixels declared for the exact current default and exposes fit context", () => {
    const covers = parseDefaultCovers(manifest, sources);
    expect(resolveDefaultCover(card, covers)).toMatchObject({
      url: sources[row.image],
      onDefaultBody: true,
    });
    expect(
      resolveDefaultCover(
        {
          ...card,
          presets: [{ name: "Plain", description: "", values: { hood: false, thickness: 1.1 } }],
        },
        covers,
      ),
    ).toBeDefined();
    expect(
      resolveDefaultCover(
        { ...card, presets: [{ ...card.presets[0], values: { thickness: 2, hood: false } }] },
        covers,
      ),
    ).toBeUndefined();
    expect(resolveDefaultCover({ ...card, heavy: false }, covers)).toBeUndefined();
    expect(resolveDefaultCover({ ...card, key: "wardrobe/hat" }, covers)).toBeUndefined();
  });

  it("does not turn unresolved disk paths or duplicate capture IDs into images", () => {
    expect(parseDefaultCovers({ ...manifest, cards: [row, row, row] }, sources).size).toBe(0);
    expect(parseDefaultCovers(manifest, {}).size).toBe(0);
    expect(
      parseDefaultCovers(
        { ...manifest, cards: [{ ...row, image: "../jacket.png" }] },
        { "../jacket.png": "/assets/not-a-preview.png" },
      ).size,
    ).toBe(0);
    expect(parseDefaultCovers({ ...manifest, format: 2 }, sources).size).toBe(0);
  });
});
