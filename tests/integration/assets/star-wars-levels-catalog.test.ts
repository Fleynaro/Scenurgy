import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { starWarsManifest, starWarsManifest1_7, starWarsSetting } from "@scenurgy/star-wars-pack";
import { walkwayProvider } from "@scenurgy/star-wars-pack/levels/walkway";
import { consoleProvider } from "@scenurgy/star-wars-pack/props/console";
import { discover } from "../../../apps/client/gallery/catalog";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";

it("discovers separate editable hall, walkway and console cards without replacing old keys", async () => {
  const { builders, catalog } = await discover({
    "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  for (const [id, category] of [
    ["theed-power-core", "Levels"],
    ["walkway", "Levels"],
    ["console", "Props"],
  ] as const) {
    const key = "star-wars/" + id;
    const cards = catalog.items.filter((item) => item.key === key);
    expect(cards).toHaveLength(1);
    const builder = builders.get(key);
    expect(builder?.category).toBe(category);
    expect(builder?.presets.length).toBeGreaterThan(1);
    expect(builder?.fields.length).toBeGreaterThanOrEqual(8);
  }
  for (const legacy of [
    "arclight-cruiser",
    "venator",
    "invisible-hand",
    "millennium-falcon",
    "death-star",
    "laat-gunship",
    "munificent",
    "star-destroyer",
  ])
    expect(builders.has("star-wars/" + legacy)).toBe(true);
});

/** Open an exact pinned manifest in the same registry used by the worker. */
async function installed(manifest: typeof starWarsManifest | typeof starWarsManifest1_7) {
  const signal = new AbortController().signal;
  const pin: PackPin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const catalog = await loadWorkerCatalog([{ pin, text: canonicalJson(manifest) }], signal);
  return { catalog, registry: await linkWorkerAssetRegistry(catalog, signal) };
}

it("links both independent object operations only in the current edition", async () => {
  const current = await installed(starWarsManifest);
  const previous = await installed(starWarsManifest1_7);
  const context = { setting: starWarsSetting };
  for (const id of [walkwayProvider, consoleProvider]) {
    const symbol = current.catalog.resolve(id, "provider", context, "");
    const type = symbol.outputs?.[0];
    if (!type) throw Error("Provider missing its output type");
    expect(current.registry.open(type, id, context)).toBeDefined();
    expect(() => previous.catalog.resolve(id, "provider", context, "")).toThrow();
  }
});

it("admits all independent forward bridge cards and their complete editable presets", async () => {
  const { builders, catalog } = await discover({
    "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  for (const [id, category] of [
    ["invisible-hand-command-bridge", "Levels"],
    ["invisible-hand-bridge-shell", "Levels"],
    ["invisible-hand-bridge-shell-visor", "Levels"],
    ["invisible-hand-bridge-shell-bulkhead", "Levels"],
    ["invisible-hand-bridge-console", "Props"],
    ["invisible-hand-bridge-terminal", "Props"],
    ["invisible-hand-bridge-pendant", "Props"],
    ["invisible-hand-bridge-seat", "Props"],
    ["invisible-hand-command-chair", "Props"],
  ] as const) {
    expect(builders.get("star-wars/" + id)?.category).toBe(category);
  }
});

it("discovers the constructed access scene, empty gallery and independent pod fittings", async () => {
  const { builders, catalog } = await discover({
    "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  for (const key of [
    "invisible-hand-escape-pod-access",
    "invisible-hand-escape-gallery",
    "invisible-hand-escape-pod-hatch",
    "invisible-hand-escape-pod-interior",
  ])
    expect(builders.has("star-wars/" + key)).toBe(true);
});

it("admits the independently registered ship overview, shaft, broadside hall and inert scenery", async () => {
  const { builders, catalog } = await discover({
    "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  for (const [id, category] of [
    ["invisible-hand-ship-layout", "Levels"],
    ["invisible-hand-express-turbolift", "Levels"],
    ["invisible-hand-broadside-gun-deck", "Levels"],
    ["invisible-hand-broadside-station", "Props"],
    ["invisible-hand-broadside-festoon", "Props"],
    ["invisible-hand-broadside-canisters", "Props"],
  ] as const) {
    expect(builders.get("star-wars/" + id)?.category).toBe(category);
  }
});
