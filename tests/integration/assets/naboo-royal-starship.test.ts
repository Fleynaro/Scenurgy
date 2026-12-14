import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { ProviderData, PreparedAsset } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import {
  buildNabooRoyalStarship,
  decodeRoyalParameters,
  linkNabooRoyalStarship,
  royalAnchors,
  royalDesign,
  royalGallery,
  royalProvider,
  royalSubject,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-royal-starship";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** @returns A real metadata lock, checked installation and one fresh scoped job.
 * This intentionally discovers the royal yacht, not all capital ship types. */
async function setup() {
  const pin = {
    namespace: starWarsManifest.namespace,
    version: starWarsManifest.version,
    digest: await canonicalHash(starWarsManifest),
  };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (request) => Promise.resolve(request.digest === pin.digest ? bytes : undefined),
  });
  const scope = { setting: starWarsSetting };
  const subject = catalog.resolve(royalSubject, "subject", scope, "/subject");
  expect(subject.label).toBe("Naboo Royal Starship");
  expect(subject.subject?.design).toBe(royalDesign);
  const operation = new AssetRegistry(catalog, [linkNabooRoyalStarship(pin)]).open(
    "star-wars:RoyalYacht",
    royalProvider,
    scope,
  );
  const frame = parseDurableId("fixture:theed", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    writerEpoch: 1,
    revision: 0,
    branch: parseLocalId("root", ""),
    job: parseLocalId("yacht", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "theed/royal",
    seed: parseWorldSeed(327),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-30, 0, -50], max: [30, 16, 50] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}

it("maps the named yacht, both pods, glazing, deck clearance and all four skids from real triangle hits at every LOD", async () => {
  const { prepare, build } = await setup(),
    recipe = await prepare();
  const { boarding, pads } = royalAnchors();
  expect(boarding?.position).toEqual([3.6, 3, 22]);
  expect(pads).toHaveLength(4);
  expect(recipe.construction.attachments[0]?.pose.rotation).toEqual(boarding?.rotation);
  const costs: number[] = [];
  for (const level of [0, 1, 2] as const) {
    const built = await build(structuredClone(recipe), level),
      surfaces = draws(recipe, built);
    const report = validateBuiltAsset(recipe, built);
    expect(extents(surfaces, 2)).toEqual([-38, 38]);
    expect(extents(surfaces, 1)[0]).toBe(0);
    expect(axisHit(surfaces, 12.28, 5.74, 2, 1)?.part).toBe("starboard.pod.nose");
    expect(axisHit(surfaces, -12.28, 5.74, 2, 1)?.part).toBe("port.pod.nose");
    expect(axisHit(surfaces, 0.03, 2.4, 1, 1)?.part).toBe("bridge.window.3");
    expect(axisHit(surfaces, 0.03, 2.4, 1, -1)?.part).toBe("shell");
    expect(axisHit(surfaces, 0, -32, 1, 1)).toBeUndefined();
    expect(axisHit(surfaces, 3.53, 22, 1, 1)).toMatchObject({ part: "sill", height: 3 });
    for (const pad of pads) {
      expect(axisHit(surfaces, pad.position[0], pad.position[2], 1, -1)).toMatchObject({
        part: pad.id,
        height: 0,
      });
    }
    const used = new Set(surfaces.map((s) => s.part));
    expect(used).toEqual(new Set(recipe.construction.lods[level]?.exactParts));
    expect(surfaces.filter((s) => s.appearance === "star-wars:nubian-finish-glazing")).toHaveLength(
      7,
    );
    expect(used.has("bridge.window.3.seal")).toBe(level !== 2);
    expect(used.has("joint.0")).toBe(level === 0);
    expect(report.bytes).toBeLessThan(950000);
    expect(built.geometry.length).toBeLessThanOrEqual(7);
    expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
    costs.push(triangleCount(built));
    // The synchronous embedding path must never drift from the worker.
    const embedded = buildNabooRoyalStarship(level);
    expect(embedded.meshes.map((m) => m.indices.length)).toEqual(
      built.geometry.map((m) => m.indices.length),
    );
    expect(embedded.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [])).toEqual(
      surfaces.map((s) => s.part),
    );
  }
  expect(costs).toEqual([28624, 9992, 2480]);
});

it("removes gear, sill, ports and optical hits together, without removing the forward hull", async () => {
  const { prepare, build } = await setup();
  const options = {
    landingGear: false,
    boarding: false,
    panes: 11,
    runningLights: true,
    beam: 110,
    spread: 96,
  };
  const recipe = await prepare(options);
  expect(recipe.construction.attachments).toHaveLength(0);
  expect(royalAnchors(options)).toEqual({ pads: [] });
  for (const level of [0, 1, 2]) {
    const surfaces = draws(recipe, await build(recipe, level));
    expect(extents(surfaces, 1)[0]).toBeGreaterThan(1);
    expect(surfaces.some((s) => s.part.endsWith(".skid") || s.part === "sill")).toBe(false);
    expect(surfaces.filter((s) => s.part.endsWith(".light"))).toHaveLength(2);
    expect(surfaces.filter((s) => s.part.match(/^bridge\.window\.\d+$/))).toHaveLength(11);
    expect(axisHit(surfaces, 0, 25, 1, 1)?.part).toBe("prow");
  }
});
it("keeps independent control extrema and each gallery bundle within the same worker lease", async () => {
  const values: Readonly<Record<string, number | boolean | string>>[] = royalGallery.presets.map(
    (p) => p.values,
  );
  for (const end of ["min", "max"] as const) {
    values.push(
      Object.fromEntries(
        royalGallery.fields.map((field) => [field.key, field.kind === "range" ? field[end] : true]),
      ),
    );
  }
  for (const p of values) {
    let prev = 32000;
    for (const lod of ["near", "mid", "far"]) {
      const model = await royalGallery.build({ ...p, lod });
      const count = model.meshes.reduce((t, m) => t + m.indices.length / 3, 0);
      expect(count).toBeLessThan(prev);
      expect(count).toBeGreaterThan(0);
      prev = count;
    }
  }
});
it("rejects unknown controls and invalid measurements instead of silently using an example", () => {
  for (const bad of [
    { style: "royal" },
    { panes: 3.5 },
    { beam: NaN },
    { polish: 101 },
    { landingGear: "yes" },
    { trimColor: 0.125 },
    { design: "star-wars:cruiser" },
    null,
  ])
    expect(() => decodeRoyalParameters(bad)).toThrow();
  expect(decodeRoyalParameters({ length: 63.125, wear: 0 }).length).toBe(63.125);
});
it("rejects over-budget work, unsupported LODs and cancelled requests before allocation", async () => {
  const { operation, prepare, token, control } = await setup();
  const input = { prepared: await prepare(), level: 0, token, budget };
  for (const short of [{ work: 1 }, { triangles: 100 }, { bytes: 100 }])
    expect(
      await operation.build({ ...input, budget: { ...budget, ...short } }, control),
    ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  expect(await operation.build({ ...input, level: 3 }, control)).toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  await expect(operation.build(input, { signal: AbortSignal.abort() })).rejects.toThrow();
});

it("keeps the actual boarding lip on the public socket across mixed dimensions, independent of world scale", async () => {
  const { prepare, build } = await setup();
  // Anti-correlated controls deliberately combine small scale with a wide
  // beam, a steep deck with a fine prow, and other non-preset combinations.
  for (let i = 0; i < 9; i++) {
    const controls = {
      length: 48 + i * 6.5,
      beam: 125 - i * 5.5,
      depth: 78 + ((i * 29) % 41),
      fullness: 75 + ((i * 23) % 46),
      bowLift: 1.5 - i * 0.375,
      bridgeWidth: i % 2 ? 114 : 78,
      diameter: i % 2 ? 75 : 120,
      spread: i % 2 ? 108 : 90,
      panes: i + 3,
    };
    const recipe = await prepare(controls),
      result = await build(recipe, i % 3);
    const { boarding, pads } = royalAnchors(controls);
    if (!boarding) throw Error("Missing boarding port");
    const surfaces = draws(recipe, result),
      sill = surfaces.filter((s) => s.part === "sill");
    const [x, y, z] = boarding.position,
      [low, high] = extents(sill, 2);
    expect(extents(sill, 0)[1]).toBeCloseTo(x, 5);
    expect(extents(sill, 1)[1]).toBeCloseTo(y, 5);
    expect((low + high) / 2).toBeCloseTo(z, 5);
    expect(high - low).toBeCloseTo(boarding.width, 5);
    for (const foot of pads)
      expect(axisHit(surfaces, foot.position[0], foot.position[2], 1, -1)?.part).toBe(foot.id);
  }
});
