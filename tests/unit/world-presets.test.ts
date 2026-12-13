import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { examples } from "../../apps/client/player/examples/catalog";
import { PresetLauncher, PresetLibrary } from "../../apps/client/player/examples/PresetLibrary";
import {
  allPresets,
  filterPresets,
  presetCards,
  scales,
  scenes,
} from "../../apps/client/player/examples/result-manifest";

describe("World preset shelf", () => {
  it("keeps every original source, stable order and unique editing keys", () => {
    expect(new Set(presetCards.map((card) => card.example.id)).size).toBe(presetCards.length);
    for (const example of examples)
      expect(presetCards.find((c) => c.example.id === example.id)?.example).toBe(example);
    const illustrated = filterPresets({ ...allPresets, illustrated: true });
    expect(presetCards.slice(0, illustrated.length)).toEqual(illustrated);
    const plain = examples.filter(
      (example) => !illustrated.some((card) => card.example === example),
    );
    expect(presetCards.slice(illustrated.length).map((card) => card.example)).toEqual(plain);
    expect(illustrated.map((c) => c.example.id)).toContain("linked-turned");
    expect(presetCards.find((c) => c.example.id === "roofs")?.image).toBeUndefined();
  });
  it("intersects scene, scale and preview facets with multi-word, case-insensitive search", () => {
    for (const scene of scenes)
      expect(filterPresets({ ...allPresets, scene }).length).toBeGreaterThan(0);
    for (const scale of scales)
      expect(filterPresets({ ...allPresets, scale }).length).toBeGreaterThan(0);
    const filters = {
      ...allPresets,
      query: "  TeAL   TRAIL ",
      scene: "Terrain",
      scale: "Site",
      illustrated: true,
    };
    expect(filterPresets(filters).map((c) => c.example.id)).toEqual(["thicket-trail"]);
    expect(filterPresets({ ...filters, scene: "City" })).toEqual([]);
    expect(filterPresets({ ...filters, scale: "Room" })).toEqual([]);
    expect(filterPresets({ ...filters, query: "abc*?" })).toEqual([]);
    expect(filterPresets(allPresets)).toEqual(presetCards);
  });
  it("finds featured results in Russian without altering the selected Director request", () => {
    const find = (query: string, scene = "") =>
      filterPresets({ ...allPresets, query, scene, illustrated: true }).map(
        ({ example }) => example,
      );
    expect(find("  ЛЕС ОЗЕРО  ").map(({ id }) => id)).toEqual(["thicket-trail"]);
    expect(find("елки озеро").map(({ id }) => id)).toEqual(["thicket-trail"]);
    expect(find("квартал высотки", "City").map(({ id }) => id)).toEqual(["linked-turned"]);
    expect(find("пещера").map(({ id }) => id)).toContain("metric-rift");
    const lounge = presetCards.find(({ example }) => example.id === "native-lounge")?.example;
    expect(find("диван")[0]).toBe(lounge);
    expect(find("диван", "City")).toEqual([]);
  });
  it("renders independent keyboard controls without submitting, granting or serializing requests", () => {
    const launcher = renderToStaticMarkup(createElement(PresetLauncher, {}));
    const html = renderToStaticMarkup(createElement(PresetLibrary));
    expect(launcher).toContain('aria-controls="preset-library"');
    expect(html).toContain('<dialog id="preset-library"');
    for (const control of [
      "Scene type",
      "World scale",
      "Search world presets",
      "Close preset library",
    ])
      expect(html).toContain('aria-label="' + control + '"');
    expect(html).toContain("With previews");
    expect(html).toContain("No preview yet");
    expect(html).not.toMatch(/Scenurgy\.GenerationPreset|catalogLock|<form|type="submit"|<canvas/);
    for (const { example, image } of presetCards) {
      expect(html).toContain('data-load-preset="' + example.id + '"');
      if (!image) continue;
      expect(html).toContain(image.kind);
      expect(html).toContain('alt="' + image.alt + '"');
      if (image.tile) expect(image.tile.row).toBeLessThan(image.tile.rows);
    }
    const tiles = presetCards.flatMap((card) => (card.image?.tile?.rows === 4 ? [card.image] : []));
    expect(new Set(tiles.map((t) => t.url)).size).toBe(1);
    expect(tiles.map((t) => t.tile?.row)).toEqual([0, 1, 2, 3]);
  });
});
