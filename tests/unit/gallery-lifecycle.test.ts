import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defineWearable, type GalleryBuilder } from "@scenurgy/asset-sdk";
import {
  acceptsKey,
  animationCard,
  curated,
  discover,
  matches,
} from "../../apps/client/gallery/catalog";
import { ModelCard } from "../../apps/client/gallery/Thumbnail";
import { buildPreview, discoverWardrobe } from "../../apps/client/gallery/wardrobe-registry";
import {
  canWear,
  initialLook,
  isGarment,
  originalAraWearableTag,
  piece,
  readLook,
  saveLook,
} from "../../apps/client/gallery/wardrobe";

const body: GalleryBuilder = {
  id: "performer",
  name: "Performer",
  category: "People",
  description: "Neutral figure.",
  fields: [],
  tags: [],
  rigged: true,
  featured: true,
  presets: [{ name: "Default", description: "Standing.", values: {} }],
  build() {
    throw Error("Do not build geometry during discovery.");
  },
  equipmentBody() {
    throw Error("Do not fit during discovery.");
  },
};

/** @param id - Stable provider pin independent of directory.
 * @returns A discoverable fixture that must never execute in the browser. */
function coat(id: string, tags?: readonly string[]) {
  return defineWearable(
    {
      id,
      name: "Coat",
      ...(tags ? { tags } : {}),
      category: "cosmetic",
      layer: "outer",
      slots: ["body:torso"],
      anchors: ["chest"],
      fields: [],
      defaults: {},
      coverage: [],
      clearance: 0,
      thickness: 0.002,
      build() {
        throw Error("Do not fit during discovery.");
      },
    },
    ["humanoid"],
  );
}

/** @returns A cloned worker catalog in deliberately unfavourable old-before-new order. */
async function installation() {
  const { catalog } = await discoverWardrobe(
    discover({
      "./people-deprecated/gallery.ts": () =>
        Promise.resolve({ default: [body, { ...body, id: "old" }] }),
      "./people/gallery.ts": () =>
        Promise.resolve({ default: [body, { ...body, id: "pilot", deprecated: true }] }),
    }),
    {
      "./kit-deprecated/wearables.ts": () => Promise.resolve({ default: [coat("kit.coat")] }),
      "./kit/wearables.ts": () => Promise.resolve({ default: [coat("kit.new-coat")] }),
    },
  );
  expect(catalog.warnings).toEqual([]);
  const installed = structuredClone(catalog);
  const card = (key: string) => {
    const found = installed.items.filter((c) => acceptsKey(c, key));
    if (found.length !== 1 || !found[0]) throw Error("Missing or ambiguous key " + key);
    return found[0];
  };
  return { installed, card };
}

describe("archived gallery cards", () => {
  it("preserves explicit lifecycle, offers current cards first and never steals a live key", async () => {
    const { installed, card } = await installation();
    const active = card("people/performer");
    expect(active.deprecated).toBeUndefined();
    expect(card("people/old").key).toBe("people-deprecated/old");
    expect(matches(card("people/pilot"), "performer deprecated")).toBe(true);
    expect(matches(active, "deprecated")).toBe(false);
    expect(animationCard(installed.items)).toBe(active);
    expect(curated(installed.items).map((c) => !!c.deprecated)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
    const archived = card("people-deprecated/performer");
    expect(animationCard([archived])).toBe(archived);
    const before = { builder: active.key, version: 1, values: {} };
    expect(readLook(installed, active, before).key).toBe(active.key);
    expect(readLook(installed, archived, before).key).toBe(archived.key);
    expect(() => readLook(installed, archived, { ...before, values: { unknown: 0 } })).toThrow();
  });

  it("resolves old garment links, chooses a matching wearer and preserves exact outfit pins", async () => {
    const { installed, card } = await installation();
    const old = card("kit/wear-kit-coat");
    expect(old.key).toBe("kit-deprecated/wear-kit-coat");
    const then = initialLook(installed, old);
    expect(then.key).toBe("people-deprecated/performer");
    expect(then.outfit[0]?.provider).toBe("kit.coat");
    const active = card("people/performer");
    const now = initialLook(installed, card("kit/wear-kit-new-coat"));
    expect(now.key).toBe(active.key);
    expect(now.outfit[0]?.provider).toBe("kit.new-coat");
    for (const look of [now, then])
      expect(readLook(installed, active, saveLook(look))).toEqual(look);
    expect(() =>
      readLook(installed, active, {
        ...saveLook(then),
        outfit: [{ ...then.outfit[0], providerVersion: "stale" }],
      }),
    ).toThrow();
  });

  it("labels both the visible heading and the usable model link without marking active cards", async () => {
    const { card } = await installation();
    const markup = (key: string) =>
      renderToStaticMarkup(
        createElement(ModelCard, {
          item: card(key),
          session: {
            readImage: () => undefined,
            request() {
              throw Error("No thumbnail jobs at render.");
            },
          },
          favorite: false,
          toggle() {},
          remember() {},
        }),
      );
    const html = markup("kit/wear-kit-coat");
    expect(html).toContain('data-deprecated="true"');
    expect(html).toContain('aria-label="Coat (deprecated)"');
    expect(html).toContain('class="deprecated-badge">deprecated</span>');
    expect(html).toContain('href="/models.html?model=kit-deprecated%2Fwear-kit-coat"');
    expect(markup("people/performer")).not.toContain("deprecated");
  });
});

describe("pinned original wardrobe", () => {
  it("loads editable pinned starter pieces, rejects authored clothes at both gates and respects clear", async () => {
    const original = coat("wardrobe.ara-top", [originalAraWearableTag]);
    const unrelated = coat("kit.authored");
    const registry = await discoverWardrobe(
      discover({
        "./characters/gallery.ts": () =>
          Promise.resolve({
            default: [
              {
                ...body,
                id: "human",
                equipmentWearableTag: originalAraWearableTag,
                equipDefaultsOnOpen: true as const,
                equipmentDefaults: [original.id],
              },
            ],
          }),
        "./characters-deprecated/gallery.ts": () => Promise.resolve({ default: [body] }),
      }),
      {
        "./wardrobe/wearables.ts": () => Promise.resolve({ default: [original] }),
        "./wardrobe-deprecated/wearables.ts": () =>
          Promise.resolve({ default: [coat("kit.old")] }),
        "./kit/wearables.ts": () => Promise.resolve({ default: [unrelated] }),
      },
    );
    const { catalog } = registry;
    expect(catalog.warnings).toEqual([]);
    const current = catalog.items.find((c) => c.key === "characters/human");
    const archived = catalog.items.find((c) => c.key === "characters-deprecated/performer");
    const originalCard = catalog.items.find((c) => c.wearable?.id === original.id);
    const unrelatedCard = catalog.items.find((c) => c.wearable?.id === unrelated.id);
    if (
      !current ||
      !archived ||
      !originalCard ||
      !unrelatedCard ||
      !isGarment(originalCard) ||
      !isGarment(unrelatedCard)
    )
      throw Error("Missing wardrobe fixtures.");
    expect(canWear(archived, originalCard)).toBe(false);
    expect(canWear(current, { ...originalCard, deprecated: true })).toBe(false);
    expect(canWear(current, unrelatedCard)).toBe(false);
    const first = initialLook(catalog, current);
    expect(first.outfit).toEqual([piece(originalCard)]);
    expect(initialLook(catalog, originalCard)).toEqual(first);
    expect(readLook(catalog, current, saveLook(first))).toEqual(first);
    const cleared = { ...first, outfit: [] };
    expect(readLook(catalog, current, saveLook(cleared))).toEqual(cleared);
    const wrong = { ...first, outfit: [piece(unrelatedCard)] };
    expect(() => readLook(catalog, current, saveLook(wrong))).toThrow("not available for");
    await expect(buildPreview(registry, current.key, wrong)).rejects.toThrow("Wearable source");
  });
});
