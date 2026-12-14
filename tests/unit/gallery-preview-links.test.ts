import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type GalleryBuilder } from "@scenurgy/asset-sdk";
import { acceptsKey, discover, readSettings } from "../../apps/client/gallery/catalog";
import { Parameters } from "../../apps/client/gallery/Parameters";
import { presetCard, presetIndex, presetLink } from "../../apps/client/gallery/preset-links";
import { PreviewExamples } from "../../apps/client/player/examples/PreviewExamples";
import { examples } from "../../apps/client/player/examples/catalog";

const instrument: GalleryBuilder = {
  id: "scope",
  name: "Telescope",
  category: "Instrument",
  description: "Reflecting telescope.",
  previousKeys: ["archive/lens"],
  tags: [],
  fields: [{ kind: "toggle", key: "cap", label: "Covered" }],
  presets: [
    { name: "Stored", description: "Closed.", values: { cap: true } },
    { name: "夜 + sky / 8″ ? #&", description: "Uncovered.", values: { cap: false } },
  ],
  build() {
    throw Error("Resolving a bookmark must not execute a builder.");
  },
};

describe("trusted gallery preview links", () => {
  it("opens a real installed preset by name, not order, also through prior keys", async () => {
    const { catalog } = await discover({
      "../optics/gallery.ts": () => Promise.resolve({ default: [instrument] }),
    });
    const name = "夜 + sky / 8″ ? #&";
    const link = new URL(presetLink("archive/lens", name), "https://example.invalid");
    expect(link.pathname).toBe("/models.html");
    const query = link.searchParams;
    expect([...query]).toEqual([
      ["model", "archive/lens"],
      ["preset", name],
    ]);
    query.set("cap", "true");
    query.set("values", '{"cap":true}');
    const item = catalog.items.find((card) => acceptsKey(card, query.get("model")));
    if (!item) throw Error("Missing installed builder");
    const index = presetIndex(item.presets, query);
    expect(index).toBe(1);
    expect(presetIndex([...item.presets].reverse(), query)).toBe(0);
    const stored = item.presets[index ?? 0];
    if (!stored) throw Error("Missing preset");
    const values = readSettings(item, { version: 1, builder: item.key, values: stored.values });
    expect(values).toEqual({ cap: false });
    const controls = renderToStaticMarkup(
      createElement(Parameters, { item, values, onInput() {}, apply() {} }),
    );
    expect(controls).toContain('<option value="1" selected="">');
    expect(controls).toContain("Uncovered.");
  });

  it("only forwards an exact, unique same-pack move from its live source key", async () => {
    const moved = {
      ...instrument,
      id: "iris",
      previousKeys: [],
      presets: [
        {
          name: "Inverted",
          description: "New location",
          values: { cap: true },
          previousModelId: "scope",
        },
      ],
    };
    const { catalog } = await discover({
      "../optics/gallery.ts": () => Promise.resolve({ default: [instrument, moved] }),
      "../foreign/gallery.ts": () => Promise.resolve({ default: [moved] }),
    });
    const source = catalog.items.find((c) => c.key === "optics/scope");
    const target = catalog.items.find((c) => c.key === "optics/iris");
    if (!source || !target) throw Error("Missing card");
    const select = (s: string) => presetCard(catalog.items, new URLSearchParams(s))?.key;
    expect(select("model=optics/scope&preset=Inverted")).toBe("optics/iris");
    expect(select("model=optics/scope&preset=Stored")).toBe("optics/scope");
    expect(select("model=optics/scope&preset=unknown")).toBe("optics/scope");
    expect(select("model=archive/lens&preset=Inverted")).toBe("optics/scope");
    expect(select("model=optics/scope&preset=Inverted&preset=Inverted")).toBe("optics/scope");
    expect(select("model=optics/scope&model=optics/scope&preset=Inverted")).toBe("optics/scope");
    expect(select("model=foreign/scope&preset=Inverted")).toBeUndefined();
    const exact = new URLSearchParams("model=optics/scope&preset=Inverted");
    expect(
      presetCard([source, target, { ...target, key: "optics/other", id: "other" }], exact),
    ).toBe(source);
    expect(
      presetCard([source, { ...target, presets: [...target.presets, ...target.presets] }], exact),
    ).toBe(source);
    expect(() =>
      readSettings(target, { version: 1, builder: source.key, values: { cap: true } }),
    ).toThrow();
  });
  it("preserves model-only bookmarks but rejects ambiguous and unavailable names", () => {
    const query = new URLSearchParams("model=optics%2Fscope&motion=1&capture=1");
    expect(presetIndex(instrument.presets, query)).toBe(0);
    query.set("preset", "Stored");
    expect(presetIndex(instrument.presets, query)).toBe(0);
    expect(presetIndex([{ name: "Other model" }], query)).toBeNull();
    expect(presetIndex([...instrument.presets, { name: "Stored" }], query)).toBeNull();
    query.append("model", "foreign/scope");
    expect(presetIndex(instrument.presets, query)).toBeNull();
    expect(query.get("motion")).toBe("1");
    expect(query.get("capture")).toBe("1");
  });

  it.each([
    "",
    "0",
    "1",
    "stored",
    "Stored%20",
    "%20",
    "%7B%22cap%22%3Afalse%7D",
    "%ZZ",
    "%00",
    "__proto__",
    "Stored&preset=Stored",
    "Stored&preset=1",
    "x".repeat(4096),
  ])("does not accept URL controls or ambiguous selectors (#%#)", (selector) => {
    const query = new URLSearchParams("model=optics%2Fscope&preset=" + selector);
    expect(presetIndex(instrument.presets, query)).toBeNull();
  });

  it("renders Cosmos in a separate group without installing any of these as world drafts", () => {
    const menu = renderToStaticMarkup(createElement(PreviewExamples));
    expect(menu).toContain("without terrain");
    expect(menu).toContain("new tab");
    expect(menu).toContain('target="_blank" rel="noopener noreferrer"');
    expect(menu).not.toContain("<button");
    expect(menu).not.toContain("layout=");
    for (const name of [
      "Solar System",
      "Binary dawn",
      "Exoplanet moons",
      "Rubble stream",
      "Galactic encounter",
      "Stellar nursery",
    ]) {
      expect(menu).toContain(
        'href="' + presetLink("cosmos/space-system", name).replaceAll("&", "&amp;") + '"',
      );
      expect(examples.some((example) => example.title === name)).toBe(false);
    }
  });
});
