import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { starWarsManifest, starWarsManifest1_9, starWarsSetting } from "@scenurgy/star-wars-pack";
import { palaceSymbols } from "@scenurgy/star-wars-pack/props/theed-palace";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

async function install(manifest: typeof starWarsManifest | typeof starWarsManifest1_9) {
  const signal = new AbortController().signal;
  const digest = await canonicalHash(manifest);
  const pin = { namespace: manifest.namespace, version: manifest.version, digest };
  const catalog = await loadWorkerCatalog([{ pin, text: canonicalJson(manifest) }], signal);
  return { catalog, registry: await linkWorkerAssetRegistry(catalog, signal), digest };
}

it("retains the published Naboo edition and links six individual fixtures in the new one", async () => {
  const before = await install(starWarsManifest1_9);
  const current = await install(starWarsManifest);
  // This was measured from the actual published hangar-and-ships edition
  // before changing the manifest, not regenerated from current expectations.
  expect(before.digest).toBe("fee5cce45b13010f2cc2b6d20cbcfd3d895a9ca49c3257b88a2ac6d9f46e407a");
  const providers = palaceSymbols.filter((x) => x.kind === "provider");
  expect(providers).toHaveLength(6);
  for (const { id } of providers) {
    const scope = { setting: starWarsSetting };
    const provider = current.catalog.resolve(id, "provider", scope, "");
    const type = provider.outputs?.[0];
    if (!type) throw Error("Expected a concrete furnishing output");
    expect(current.registry.open(type, id, scope)).toBeDefined();
    expect(() => before.catalog.resolve(id, "provider", scope, "")).toThrow();
  }
});
