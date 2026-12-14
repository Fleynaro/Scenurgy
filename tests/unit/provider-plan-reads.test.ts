import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";

/** @param provider - Exact data-only symbol to load as part of the verified manifest.
 * @returns A real catalog lock or a strict metadata admission error. */
async function load(provider: SymbolDefinition) {
  const artifact = {
    namespace: "guild",
    version: "2.0.0",
    schemaVersion: 1,
    dependencies: [],
    symbols: [
      { id: "guild:local", kind: "setting", label: "Local" },
      { id: "guild:Chair", kind: "type", label: "Chair" },
      provider,
    ],
  };
  return loadCatalog(
    [
      {
        namespace: artifact.namespace,
        version: artifact.version,
        digest: await canonicalHash(artifact),
      },
    ],
    { read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(artifact))) },
  );
}

const offer = {
  id: "guild:timber",
  label: "Timber",
  kind: "provider",
  outputs: ["guild:Chair"],
} as const;

it("pins distinct provider read declarations and leaves omitted metadata absent", async () => {
  const original = await load(offer);
  const opted = await load({ ...offer, planReads: ["layout:support.v1", "gallery:rare.v2"] });
  const scope = { setting: "guild:local" };
  const declared = opted.resolve(offer.id, "provider", scope, "/provider");
  expect(declared.planReads).toEqual(["gallery:rare.v2", "layout:support.v1"]);
  expect(Object.isFrozen(declared.planReads)).toBe(true);
  expect(original.resolve(offer.id, "provider", scope, "/provider")).not.toHaveProperty(
    "planReads",
  );
  expect(opted.lock).not.toBe(original.lock);
});

it.each<readonly [SymbolDefinition]>([
  [{ id: "guild:timber", kind: "type", label: "Timber", planReads: ["layout:support.v1"] }],
  [{ ...offer, planReads: [] }],
  [{ ...offer, planReads: ["layout:support.v1", "layout:support.v1"] }],
  [{ ...offer, planReads: ["read arbitrary floor"] }],
  [{ ...offer, planReads: Array.from({ length: 17 }, (_, slot) => "layout:read." + String(slot)) }],
])("rejects invalid read declarations on verified metadata %#", async (row) => {
  await expect(load(row)).rejects.toMatchObject({
    code: "InvalidRequirement",
    path: expect.stringContaining("/planReads") as unknown,
  });
});
