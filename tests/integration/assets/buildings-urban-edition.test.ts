import { expect, it } from "vitest";
import { buildingsManifest, legacyBuildingsManifest1_3 } from "@scenurgy/buildings-pack";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { budget, fixture, output, provider, scope } from "./industrial-fixture";
import { triangleCount } from "./starship-probes";

it("keeps the original 1.3 industrial digest and extends only 1.4 with the market and court", async () => {
  const { input, control, catalog } = await fixture();
  // Independent of the current inventory: this digest is from main before
  // mixed-use apartment frontages and the two new civic assemblies.
  const legacy = legacyBuildingsManifest1_3;
  const digest = await canonicalHash(legacy);
  expect(digest).toBe("6331304544ea1eaebcfb3f9c18d709ed0f3a446f37c490997d0e7141795b1da5");
  expect(legacy.version).toBe("1.3.0");
  expect(buildingsManifest.version).toBe("1.4.0");
  expect(await canonicalHash(buildingsManifest)).toBe(
    "24f5841df99632daedc9bd51d690942f97ac83b383c8eb3ff824c5d0ebe4b233",
  );
  const { symbols } = buildingsManifest;
  expect(symbols.slice(0, legacy.symbols.length)).toEqual(legacy.symbols);
  expect(new Set(symbols.map((s) => s.id)).size).toBe(symbols.length);
  expect(symbols.slice(legacy.symbols.length).map((s) => s.label)).toEqual(
    expect.arrayContaining(["MarketBank", "MarketCounter", "SportsHall", "CourtSlab"]),
  );

  const pin = { namespace: legacy.namespace, version: legacy.version, digest };
  const district = {
    schemaVersion: 1,
    namespace: "district",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: scope.setting, kind: "setting", label: "Retained industrial district" }],
  };
  const site = {
    namespace: district.namespace,
    version: district.version,
    digest: await canonicalHash(district),
  };
  const encoder = new TextEncoder();
  const bytes = new Map([
    [pin.digest, encoder.encode(canonicalJson(legacy))],
    [site.digest, encoder.encode(canonicalJson(district))],
  ]);
  const oldCatalog = await loadCatalog([pin, site], {
    read: (requested) => Promise.resolve(bytes.get(requested.digest)),
  });
  const old = await linkWorkerAssetRegistry(oldCatalog, control.signal);
  const workshop = old.open(output, provider, scope);
  const result = await workshop.prepare(
    { ...input, catalog: oldCatalog.lock, params: { floors: 1, interior: false } },
    control,
  );
  if (result.kind !== "Witness") throw Error("Industrial catalog no longer links");
  expect(result.value.packageDigest).toBe(digest);
  const restored = await workshop.build(
    { prepared: result.value, level: 2, budget, token: input.token },
    control,
  );
  if (restored.kind !== "Witness") throw Error("Missing industrial assembly");
  expect(triangleCount(restored.value)).toBeGreaterThan(0);

  // Check the two new uses through the same operation, not the gallery.
  const current = await linkWorkerAssetRegistry(catalog, control.signal);
  const previous = old.open("buildings:CommercialBuilding", "buildings:commercial", scope);
  const active = current.open("buildings:CommercialBuilding", "buildings:commercial", scope);
  for (const [purpose, marketRoof, type] of [
    ["market", "monitor", "buildings:MarketCounter"],
    ["sports", "enclosed", "buildings:CourtSlab"],
  ] as const) {
    const params = { purpose, marketRoof, width: 30, depth: 25, floors: 1, interior: true };
    await expect(
      previous.prepare({ ...input, catalog: oldCatalog.lock, params }, control),
    ).rejects.toMatchObject({ code: "InvalidAsset" });
    const prepared = await active.prepare({ ...input, params }, control);
    if (prepared.kind !== "Witness") throw Error("Cannot prepare " + purpose);
    expect(prepared.value.construction.parts.map((part) => part.type)).toContain(type);
    const built = await active.build(
      { prepared: prepared.value, level: 0, budget, token: input.token },
      control,
    );
    if (built.kind !== "Witness") throw Error("Cannot build " + purpose);
    expect(triangleCount(built.value)).toBeGreaterThan(0);
  }
}, 30000);
