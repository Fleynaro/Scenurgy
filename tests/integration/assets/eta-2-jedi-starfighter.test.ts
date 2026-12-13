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
  buildEta2,
  decodeEta2Parameters,
  linkEta2,
  eta2Anchors,
  eta2Design,
  eta2Gallery,
  eta2Provider,
  eta2Subject,
  eta2Anakin,
  eta2ObiWan,
  kenobiEta2Subject,
} from "@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter";
import {
  axisHit,
  budget,
  draws,
  section,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** @returns A real metadata lock, checked installation and one fresh scoped job.
 * This intentionally discovers the Eta-2 aircraft, not all capital ship types. */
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
  const subject = catalog.resolve(eta2Subject, "subject", scope, "/subject");
  expect(subject.label).toBe("Anakin Skywalker's Eta-2 Jedi Starfighter");
  expect(subject.subject?.design).toBe(eta2Design);
  expect(catalog.resolve(kenobiEta2Subject, "subject", scope, "/subject").subject?.design).toBe(
    eta2Design,
  );
  const operation = new AssetRegistry(catalog, [linkEta2(pin)]).open(
    "star-wars:Starfighter",
    eta2Provider,
    scope,
  );
  const frame = parseDurableId("fixture:hangar", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    writerEpoch: 1,
    revision: 0,
    branch: parseLocalId("root", ""),
    job: parseLocalId("interceptor", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "hangar/eta2",
    seed: parseWorldSeed(202),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-3.2, 0, -3.3], max: [3.2, 4, 3.3] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}

it("keeps the fork empty, the canopy seated and the four grounded contact pads on their deck datum across real LODs", async () => {
  const { prepare, build } = await setup(),
    recipe = await prepare(),
    costs: number[] = [];
  const { berth, pads } = eta2Anchors();
  expect(berth?.position).toEqual([0, 0, 0]);
  expect(pads).toHaveLength(4);
  expect(recipe.construction.attachments).toMatchObject([
    { id: "deck", contract: "star-wars:hand.deckMount", version: 1 },
  ]);
  for (const level of [0, 1, 2] as const) {
    const built = await build(structuredClone(recipe), level),
      all = draws(recipe, built);
    const report = validateBuiltAsset(recipe, built);
    expect(report.bytes).toBeLessThan(780000);
    expect(built.geometry.length).toBeLessThanOrEqual(11);
    expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
    expect(extents(all, 2)[0]).toBeCloseTo(-2.735, 5);
    expect(extents(all, 2)[1]).toBeCloseTo(2.735, 5);
    expect(extents(all, 1)[0]).toBe(0);
    expect(section(all, 2.2)).toHaveLength(2);
    expect(axisHit(all, 0, 1.88, 1, 1)).toBeUndefined();
    expect(axisHit(all, 0, -0.97, 1, 1)?.part).toBe("lid.crown");
    expect(axisHit(all, 0.045, 0.954, 2, 1)?.part).toBe("porthole");
    expect(axisHit(all, -1.105, -0.365, 1, 1)?.part).toBe("socket.cover");
    for (const pad of pads)
      expect(axisHit(all, pad.position[0], pad.position[2], 1, -1)).toMatchObject({
        part: pad.id,
        height: 0,
      });
    expect(new Set(all.map((r) => r.part))).toEqual(
      new Set(recipe.construction.lods[level]?.exactParts),
    );
    const embedded = buildEta2(level);
    expect(embedded.meshes.map((m) => m.indices.length)).toEqual(
      built.geometry.map((m) => m.indices.length),
    );
    expect(embedded.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [])).toEqual(
      all.map((s) => s.part),
    );
    costs.push(triangleCount(built));
  }
  expect(costs[1]).toBeLessThan(costs[0] ?? 0);
  expect(costs[2]).toBeLessThan(costs[1] ?? 0);
});
it("exposes the actual pilot seat and an oppositely mounted socket after moving the lid and removing the cap", async () => {
  const { prepare, build } = await setup();
  const o = { ...eta2ObiWan, cover: false, portSocket: false, canopy: 62, opacity: 22 };
  const recipe = await prepare(o),
    { socket } = eta2Anchors(o);
  if (!socket) throw Error("Missing empty socket");
  expect(socket.position[0]).toBeGreaterThan(1);
  expect(recipe.construction.parts.some((f) => f.id === "socket.cover")).toBe(false);
  expect(recipe.construction.attachments.map((a) => a.id)).toEqual(["deck", "socket"]);
  expect(
    recipe.construction.slots.filter((s) => s.appearance === "star-wars:eta2-coat.glaze"),
  ).toHaveLength(4);
  expect(recipe.construction.slots.find((s) => s.part === "lid.crown")?.optical).toEqual({
    kind: "transmissive",
    transmittance: 0.78,
  });
  for (const level of [0, 1, 2]) {
    const all = draws(recipe, await build(recipe, level));
    expect(axisHit(all, 0.02, -0.81, 1, 1)?.part).toBe("seat");
    expect(axisHit(all, socket.position[0], socket.position[2], 1, 1)?.part).toBe("socket.seal");
    expect(extents(all, 1)[1]).toBeGreaterThan(2.65);
    expect(all.some((s) => s.part === "socket.cover")).toBe(false);
  }
});
it("decouples paint from geometry, assignment identity and independent static hinges", async () => {
  const { prepare, build } = await setup();
  const base = await prepare(eta2Anakin),
    paint = await prepare({ ...eta2Anakin, paintColor: eta2ObiWan.paintColor });
  expect(base.digest).not.toBe(paint.digest);
  expect(geometryDigest(await build(base, 0))).toBe(geometryDigest(await build(paint, 0)));
  const paintOnly = buildEta2(0, { paintColor: 0x2345cf }).meshes.find(
    (m) => m.material === "star-wars:eta2-coat.enamel",
  );
  expect(paintOnly?.color).toEqual([0x23 / 255, 0x45 / 255, 0xcf / 255]);
  const folded = draws(base, await build(base, 1));
  const recipe = await prepare({
    upperFoils: 84,
    lowerFoils: 0,
    gear: false,
    bands: 0,
    insignia: false,
  });
  const open = draws(recipe, await build(recipe, 1));
  const edges = (all: typeof open, part: string) =>
    extents(
      all.filter((s) => s.part === part),
      1,
    );
  expect(edges(open, "starboard.upper")[1] - edges(folded, "starboard.upper")[1]).toBeGreaterThan(
    0.42,
  );
  expect(edges(open, "starboard.lower")).toEqual(edges(folded, "starboard.lower"));
  expect(eta2Anchors({ gear: false })).toEqual({ pads: [] });
  expect(recipe.construction.attachments).toHaveLength(0);
  expect(
    open.some(
      (s) => s.part.endsWith(".shoe") || s.part.includes(".bar") || s.part.includes(".mark"),
    ),
  ).toBe(false);
});
it("checks all five inspector presets, independent extremes and held-out poses through the actual SDK builder", async () => {
  const values: Readonly<Record<string, string | number | boolean>>[] = eta2Gallery.presets.map(
    (a) => a.values,
  );
  for (const end of ["min", "max"] as const)
    values.push(
      Object.fromEntries(
        eta2Gallery.fields.map((f) => [f.key, f.kind === "range" ? f[end] : true]),
      ),
    );
  for (let i = 0; i < 6; i++)
    values.push({
      length: 4.6 + i * 0.36,
      span: 113 - 4 * i,
      forkGap: 78 + i * 8,
      cabinHeight: 112 - 4 * i,
      lowerFoils: 90,
      upperFoils: i * 17,
      foilWidth: 111,
      depth: 128,
      lift: -0.14,
      sweep: 0.15,
      stance: 114,
      canopy: i * 13,
      gear: i % 2 === 1,
      cover: i % 3 === 1,
      upholstery: false,
      opacity: i === 1 ? 100 : 18,
    });
  for (const v of values) {
    let prior = 20000;
    for (const lod of ["near", "mid", "far"]) {
      const model = await eta2Gallery.build({ ...v, lod });
      const cost = model.meshes.reduce((s, m) => s + m.indices.length / 3, 0);
      expect(cost).toBeLessThan(prior);
      expect(cost).toBeGreaterThan(0);
      prior = cost;
    }
  }
}, 12000);
it("rejects unsupported controls, incomplete replay data and over-budget or cancelled builds", async () => {
  for (const bad of [
    null,
    { owner: "Anakin" },
    { ribs: 8.1 },
    { upperFoils: 101 },
    { paintColor: 0.2 },
    { span: NaN },
    { gear: "yes" },
    { design: "star-wars:naboo-n1-v1" },
  ])
    expect(() => decodeEta2Parameters(bad)).toThrow();
  const { operation, prepare, token, control } = await setup();
  const prepared = await prepare(),
    input = { prepared, level: 0, token, budget };
  const altered = { ...prepared, parameters: { design: eta2Design, length: 5.47 } };
  await expect(operation.build({ ...input, prepared: altered }, control)).rejects.toThrow();
  for (const small of [{ work: 1 }, { triangles: 500 }, { bytes: 100 }])
    expect(
      await operation.build({ ...input, budget: { ...budget, ...small } }, control),
    ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  expect(await operation.build({ ...input, level: 3 }, control)).toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  await expect(operation.build(input, { signal: AbortSignal.abort() })).rejects.toThrow();
});
