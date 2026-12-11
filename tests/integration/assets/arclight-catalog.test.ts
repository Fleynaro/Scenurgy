import { expect, it } from "vitest";
import { atlasManifest, atlasSetting } from "@scenurgy/atlas-pack";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { arclightDesign, starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { loadWorkerCatalog } from "../../../apps/client/compute/logic/logic-input";

/** @param alternate - Relabel the setting while retaining its version and operation names.
 * @returns The actual worker catalog and registry built from both settings' manifest bytes. */
async function install(alternate = false) {
  const manifest = alternate
    ? {
        ...starWarsManifest,
        symbols: starWarsManifest.symbols.map((s) =>
          s.id === starWarsSetting ? { ...s, label: "Another edition" } : s,
        ),
      }
    : starWarsManifest;
  const manifests = await Promise.all(
    [manifest, atlasManifest].map(async (m) => ({
      pin: { namespace: m.namespace, version: m.version, digest: await canonicalHash(m) },
      text: canonicalJson(m),
    })),
  );
  const signal = new AbortController().signal;
  const catalog = await loadWorkerCatalog(manifests, signal);
  return { catalog, registry: await linkWorkerAssetRegistry(catalog, signal) };
}

const scope = { setting: starWarsSetting };
const operation = "star-wars:arclightCruiser";

it("discovers the cruiser and its repeatable design only within the installed Star Wars setting", async () => {
  const { catalog, registry } = await install();
  expect(catalog.resolve("arclight", "design", scope, "")).toMatchObject({
    id: arclightDesign,
    design: { type: "star-wars:Cruiser", edition: "v1" },
  });
  expect(registry.discover("cruiser", scope)).toMatchObject([
    { availability: "Linked", symbol: { id: operation, outputs: ["star-wars:Cruiser"] } },
  ]);
  expect(typeof registry.open("cruiser", operation, scope).build).toBe("function");
  expect(() => catalog.resolve(arclightDesign, "design", { setting: atlasSetting }, "")).toThrow();
  expect(() => registry.open("star-wars:Cruiser", operation, { setting: atlasSetting })).toThrow();
});

it("keeps an independently pinned same-version manifest discoverable without linking different code", async () => {
  const { registry } = await install(true);
  expect(registry.discover("cruiser", scope)).toMatchObject([
    { availability: "Unlinked", symbol: { id: operation } },
  ]);
  expect(() => registry.open("cruiser", operation, scope)).toThrow(
    "Provider code is unavailable at its pinned manifest",
  );
});

it("loads an asynchronous registration only after a digest match and fences cancellation during loading", async () => {
  const foreign = await install(true);
  const current = await install();
  const controller = new AbortController();
  let calls = 0;
  const delayed = {
    current: {
      manifest: starWarsManifest,
      link: async () => {
        calls++;
        await Promise.resolve();
        controller.abort(new Error("Expired lease"));
        return [];
      },
    },
  };
  await linkWorkerAssetRegistry(foreign.catalog, controller.signal, [delayed]);
  expect(calls).toBe(0);
  await expect(
    linkWorkerAssetRegistry(current.catalog, controller.signal, [delayed]),
  ).rejects.toThrow("Expired lease");
  expect(calls).toBe(1);
});
