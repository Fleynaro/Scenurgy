import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { atlasManifest, atlasSetting, kestrelDesign, linkAtlasCourier } from "@scenurgy/atlas-pack";
import {
  meridianManifest,
  meridianSetting,
  tidemarkArtifacts,
  tidemarkDesign,
  linkMeridianCourier,
} from "@scenurgy/meridian-pack";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { measureStaticPlacement } from "@scenurgy/asset-sdk";

/** Load the shipment bytes and both manifest locks through the same ports the production coordinator sees. */
async function install(reverse: boolean, missing = false) {
  const manifests = [atlasManifest, meridianManifest];
  const packs = await Promise.all(
    manifests.map(async (m) => ({
      namespace: m.namespace,
      version: m.version,
      digest: await canonicalHash(m),
    })),
  );
  const [atlas, meridian] = packs;
  if (atlas === undefined || meridian === undefined) throw new Error("Fixture pack absent");
  const bytes = new Map(
    await Promise.all(
      manifests.map(
        async (m) => [await canonicalHash(m), new TextEncoder().encode(canonicalJson(m))] as const,
      ),
    ),
  );
  const cat = await loadCatalog(reverse ? [meridian, atlas] : [atlas, meridian], {
    read: (pin) => Promise.resolve(bytes.get(pin.digest)),
  });
  const model = (p: string, n: string, level: 0 | 1) =>
    readFile(
      new URL(
        "../../../asset-packs/" +
          p +
          "/courier/" +
          n +
          "-" +
          (level === 0 ? "near" : "far") +
          ".glb",
        import.meta.url,
      ),
    );
  const links = [
    linkAtlasCourier(atlas, { read: (level) => model("atlas", "kestrel", level) }),
    linkMeridianCourier(meridian, {
      read: (level) =>
        missing ? Promise.resolve(undefined) : model("meridian", "tidemark", level),
    }),
  ];
  return { cat, registry: new AssetRegistry(cat, reverse ? links.reverse() : links) };
}
const durable = (name: string) => parseDurableId("fixture:" + name, "");
const control = { signal: new AbortController().signal };
const input = async (catalog: string, design: string) =>
  ({
    catalog,
    params: { design },
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-8, 0, -8], max: [8, 6, 8] },
    frame: durable("pad"),
    seed: parseWorldSeed(1729),
    feature: "postal/bay/1",
    token: {
      world: durable("world"),
      timeline: durable("timeline"),
      writerEpoch: 1,
      revision: 0,
      session: durable("s"),
      branch: parseLocalId("root", ""),
      job: parseLocalId("build", ""),
    },
    budget: { bytes: 1024 * 1024, triangles: 4000, work: 128 },
  }) as const;

it("resolves the same courier alias against two shipped setting manifests, independent of installation order", async () => {
  const forward = await install(false),
    backward = await install(true);
  expect(forward.cat.lock).toBe(backward.cat.lock);
  for (const { cat, registry } of [forward, backward]) {
    for (const [setting, provider, design, other] of [
      [atlasSetting, "atlas:courierModel", kestrelDesign, tidemarkDesign],
      [meridianSetting, "meridian:courierModel", tidemarkDesign, kestrelDesign],
    ] as const) {
      const scope = { setting };
      // A fully qualified cross-setting design is still ineligible. Looking
      // it up may not silently switch the setting for this or another role.
      expect(registry.discover("courier", scope).map((o) => o.symbol.id)).toEqual([provider]);
      expect(() => cat.resolve(other, "design", scope, "/design")).toThrow();
      expect(cat.resolve(design, "design", scope, "").id).toBe(design);
      const op = registry.open("courier", provider, scope);
      await expect(op.prepare(await input(cat.lock, other), control)).rejects.toMatchObject({
        code: "InvalidRequirement",
      });
      const prepared = await op.prepare(await input(cat.lock, design), control);
      expect(prepared.kind).toBe("Witness");
      if (prepared.kind !== "Witness") throw new Error("Expected selected courier");
      const built = await op.build(
        { ...(await input(cat.lock, design)), prepared: prepared.value, level: 1 },
        control,
      );
      // Both providers must actually build their independently authored bytes;
      // an alias-only fixture could pass even if they shared a model.
      if (built.kind !== "Witness") throw new Error("Expected actual coarse model");
      expect(built.value.geometry.reduce((n, b) => n + b.indices.length / 3, 0)).toBe(
        setting === atlasSetting ? 540 : 268,
      );
    }
  }
});

it("measures the Tidemark's twin contacts, envelope, paint-only variation and missing pinned dependency", async () => {
  const { cat, registry } = await install(false);
  const scope = { setting: meridianSetting },
    op = registry.open("courier", "meridian:courierModel", scope);
  const base = await input(cat.lock, tidemarkDesign);
  const first = await op.prepare(base, control),
    paint = await op.prepare(
      { ...base, params: { design: tidemarkDesign, finish: "harbor" } },
      control,
    );
  if (first.kind !== "Witness" || paint.kind !== "Witness")
    throw new Error("Expected both paint variants");
  expect(paint.value.digest).not.toBe(first.value.digest);
  expect(paint.value.construction.parts).toEqual(first.value.construction.parts);
  expect(paint.value.construction.colliders).toEqual(first.value.construction.colliders);
  expect(cat.resolve("meridian:tidemark-one", "subject", scope, "").subject?.design).toBe(
    tidemarkDesign,
  );
  for (const level of [0, 1] as const) {
    const b = await op.build({ ...base, prepared: first.value, level }, control);
    if (b.kind !== "Witness") throw new Error("Expected pinned geometry");
    const m = measureStaticPlacement(first.value, b.value, {
      frame: base.frame,
      scope: base.scope,
      pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      floor: { frame: base.frame, height: 0, min: [-5, -5], max: [5, 5] },
    });
    if (level === 1) {
      // A visually faithful far mesh must not silently certify physical readiness.
      expect(m).toEqual({ kind: "Unknown", reason: "IncompleteContext" });
      expect(b.value.geometry.reduce((n, g) => n + g.indices.length / 3, 0)).toBe(
        tidemarkArtifacts[1].triangles,
      );
      continue;
    }
    if (m.kind !== "Witness")
      throw new Error("Expected two real underside contacts: " + JSON.stringify(m));
    expect(m.contacts).toEqual(["portRunner.landing", "starRunner.landing"]);
    expect(m.bounds.min[0]).toBeCloseTo(-2.25, 5);
    expect(m.bounds.max[0]).toBeCloseTo(2.25, 5);
    expect(m.bounds.min[2]).toBe(-3.5);
    expect(m.bounds.max[2]).toBe(3.5);
    expect(m.bounds.max[1]).toBeCloseTo(2.2, 5);
    expect(b.value.geometry.reduce((n, g) => n + g.indices.length / 3, 0)).toBe(
      tidemarkArtifacts[level].triangles,
    );
  }
  // Installing all declarations is not evidence the pinned original bytes
  // are still available after a cache eviction or a machine change.
  const missing = (await install(false, true)).registry.open(
    "courier",
    "meridian:courierModel",
    scope,
  );
  await expect(
    missing.build({ ...base, prepared: first.value, level: 0 }, control),
  ).rejects.toMatchObject({ code: "PackageUnavailable" });
});
