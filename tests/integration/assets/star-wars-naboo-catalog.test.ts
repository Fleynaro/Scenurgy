import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { starWarsManifest, starWarsManifest1_8, starWarsSetting } from "@scenurgy/star-wars-pack";
import {
  royalDesign,
  royalProvider,
  royalSubject,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-royal-starship";
import {
  nabooN1Design,
  nabooN1Provider,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-n1-starfighter";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

async function install(manifest: typeof starWarsManifest | typeof starWarsManifest1_8) {
  const signal = new AbortController().signal;
  const pin: PackPin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const catalog = await loadWorkerCatalog([{ pin, text: canonicalJson(manifest) }], signal);
  return { catalog, registry: await linkWorkerAssetRegistry(catalog, signal) };
}

it("links each canonically named Naboo craft to its own versioned operation without changing 1.8", async () => {
  const current = await install(starWarsManifest);
  const old = await install(starWarsManifest1_8);
  const context = { setting: starWarsSetting };
  expect(current.catalog.resolve(royalSubject, "subject", context, "").label).toBe(
    "Naboo Royal Starship",
  );
  expect(current.catalog.resolve(royalSubject, "subject", context, "").subject?.design).toBe(
    royalDesign,
  );
  expect(current.catalog.resolve(nabooN1Design, "design", context, "").label).toBe(
    "Naboo N-1 Starfighter",
  );
  for (const id of [royalProvider, nabooN1Provider]) {
    const type = current.catalog.resolve(id, "provider", context, "").outputs?.[0];
    if (!type) throw Error("The independent craft has no output type");
    expect(current.registry.open(type, id, context)).toBeDefined();
    expect(() => old.catalog.resolve(id, "provider", context, "")).toThrow();
  }
});
