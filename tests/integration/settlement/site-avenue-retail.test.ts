import { expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { parcelCells, siteApproach } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import { promenadeSitePack } from "@scenurgy/settlement-pack/specialists/course";
import {
  avenueSitePack,
  cavernSitePack,
  districtSitePack,
  installSiteProviders,
  reachSitePack,
  regionalSitePack,
  siteContext,
  strataSitePack,
} from "@scenurgy/settlement-pack/specialists";

// No automatically discovered offers. This is a provider compatibility
// check, not an authored request, a placement or a worker registration.
const base = [
  districtSitePack,
  reachSitePack,
  promenadeSitePack,
  strataSitePack,
  regionalSitePack,
  avenueSitePack,
  cavernSitePack,
];
const paths = [...base, siteBuildings];

it("resolves retail service and its exact stock reader through the public building pack", async () => {
  const kit = await installSiteProviders(paths);
  const independent = await installSiteProviders([...paths].reverse());
  const declared = siteBuildings.recipes.find((row) => row.type === "built:Shop");
  if (!declared) throw Error("Missing declared shop constructor");
  expect(kit.metadata.lock).toBe(
    "102ca9cb56d6be831319f65a68fcdee704fd0f2d0ff7fd28f2bc9f07f2d2c9bf",
  );
  expect(kit.stock.rows).toHaveLength(26);
  expect(kit.metadata.packPin("built")?.digest).toBe(
    "e4e3a33d7728e6f948670f8ba6da8449102f80d1864c36ad23adfa0ffb4b0303",
  );
  expect(independent.metadata.lock).toBe(kit.metadata.lock);
  for (const { metadata, stock } of [kit, independent]) {
    for (const p of paths)
      expect(metadata.packPin(p.namespace)).toEqual(kit.metadata.packPin(p.namespace));
    for (const namespace of ["move", "habitat", "traverse", "karst", "feeder"])
      expect(metadata.packPin(namespace)).toBeUndefined();
    const outputs = [...metadata.providerOutputsForType("built:Retail", siteContext)].map(
      ({ provider, type }) => [provider.id, type],
    );
    expect(outputs).toEqual([["built:build.Shop", "built:Shop"]]);
    expect(metadata.isSubtype("built:Office", "built:Business")).toBe(true);
    expect(metadata.isSubtype("built:Office", "built:Retail")).toBe(false);
    expect(stock.policy.uses.filter((u) => u.operation === "built:use.Retail")).toEqual([
      { operation: "built:use.Retail", type: "built:Retail" },
    ]);
    expect(metadata.resolve("built:use.Retail", "operation", siteContext, "").signature).toEqual({
      args: [{ kind: "entity" }],
      result: { kind: "boolean" },
    });
    const row = stock.offer("built:build.Shop", "built:Shop");
    if (!row) throw Error("A declared interface lacks its concrete offer");
    expect(row).toBe(stock.form("built:Shop"));
    expect(row.build).toBe(declared.build);
    expect(row.verify).toBe(declared.verify);
    expect(row).toMatchObject({
      services: ["built:Business", "built:Retail", "site:Trade"],
      parcel: { widthM: 28, depthM: 24 },
      floors: 2,
      maxFloors: 12,
      entrance: true,
      water: false,
    });
    for (const type of row.services) expect(metadata.isSubtype(row.type, type)).toBe(true);
    expect(siteApproach(row, "built:Business", ["built:Retail"])).toBe(true);
    expect(stock.offer("built:build.Office", "built:Shop")).toBeUndefined();
  }
});

it("keeps the survey parcel and signed block limits distinct for the same licensed builder", async () => {
  const { stock } = await installSiteProviders(paths);
  const shop = stock.form("built:Shop");
  if (!shop) throw Error("Missing linked parcel");
  // A local 4 m survey must budget a 7 by 7 pad. That many cells can be
  // reserved inside a larger survey, not inside the six-cell signed core.
  const retained = parcelCells(shop, 4);
  expect(retained).toEqual({ width: 7, depth: 7 });
  expect(retained.width).toBeGreaterThan(frontierSide - 2);
  // A width of five at exactly 5.6 m is 28 m. One ULP less must not
  // qualify. These are span conditions, not clearance or site proofs.
  const threshold = 28 / 5;
  const below = parcelCells(shop, threshold - 2 ** -50);
  expect(below).toEqual({ width: 7, depth: 5 });
  expect(below.width).toBeGreaterThan(frontierSide - 2);
  const eligible = parcelCells(shop, threshold);
  expect(eligible).toEqual({ width: 5, depth: 5 });
  expect(Math.max(eligible.width, eligible.depth)).toBeLessThanOrEqual(frontierSide - 2);
});

it("does not certify a missing constructor or lend its lock to a changed footprint", async () => {
  const without = await installSiteProviders(base);
  expect(without.metadata.lock).toBe(
    "36f6268b34270eefc8e50d305197c5036722cecbdc8fb6e6758514275e333019",
  );
  expect(without.stock.form("built:Shop")).toBeUndefined();
  expect(() => [...without.metadata.providerOutputsForType("built:Retail", siteContext)]).toThrow();
  const missing = siteBuildings.recipes.filter((r) => r.type !== "built:Shop");
  await expect(
    installSiteProviders([...base, { ...siteBuildings, recipes: missing }]),
  ).rejects.toThrow(/Missing constructor/u);
  const changed = siteBuildings.recipes.map((r) =>
    r.type === "built:Shop" ? { ...r, parcel: { widthM: 28.125, depthM: 24 } } : r,
  );
  const revised = await installSiteProviders([...base, { ...siteBuildings, recipes: changed }]);
  expect(revised.metadata.lock).not.toBe((await installSiteProviders(paths)).metadata.lock);
});
