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
  actisInspectionManifest,
  actisProvider,
  decodeActis,
  linkActis,
  decodeEta2Parameters,
  linkEta2,
  eta2Anchors,
  eta2Design,
  eta2FlightGallery as eta2Gallery,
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
async function setup(refit = false) {
  const manifest = refit ? await actisInspectionManifest() : starWarsManifest;
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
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
  const operation = new AssetRegistry(catalog, [refit ? linkActis(pin) : linkEta2(pin)]).open(
    "star-wars:Starfighter",
    refit ? actisProvider : eta2Provider,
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
it("checks all inspector presets, independent extremes and held-out poses through the actual SDK builder", async () => {
  const values: Readonly<Record<string, string | number | boolean>>[] = eta2Gallery.presets.map(
    (a) => a.values,
  );
  for (const end of ["min", "max"] as const)
    values.push(
      Object.fromEntries(
        eta2Gallery.fields.map((f) => [
          f.key,
          f.kind === "range"
            ? f[end]
            : f.kind === "select"
              ? end === "min"
                ? (f.options[0]?.value ?? "")
                : (f.options.at(-1)?.value ?? "")
              : true,
        ]),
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

it("keeps the complete off-centre cassette clear through every plating layer and LOD", async () => {
  const { prepare, build } = await setup(true);
  // The narrowest planform, maximum shift forward and fully folded blades
  // are the difficult combination: a centre ray alone misses a trapped leg.
  for (const side of [-1, 1]) {
    const params = {
      portSocket: side < 0,
      cover: false,
      span: 91,
      sweep: 0.15,
      depth: 128,
      foilWidth: 111,
      lift: -0.14,
      edgeBevel: 130,
      canopy: 68,
    };
    const recipe = await prepare(params);
    expect(recipe.construction.attachments.map((a) => a.id)).toEqual([
      "deck",
      "socket",
      "pilot",
      "eye",
      "boarding",
    ]);
    expect(recipe.construction.attachments.find((a) => a.id === "socket")).toMatchObject({
      contract: "star-wars:hand.deckMount",
      version: 1,
      pose: { position: [0, 0, 0] },
    });
    for (const lod of [0, 1, 2]) {
      const built = await build(recipe, lod),
        all = draws(recipe, built);
      validateBuiltAsset(recipe, built);
      expect(new Set(all.map((a) => a.part))).toEqual(
        new Set(recipe.construction.lods[lod]?.exactParts),
      );
      for (const x of [-0.429, 0, 0.429])
        for (const z of [-0.305, 0, 0.305]) {
          const hit = axisHit(all, side * 1.219 + x, 0.045 + z, 1, 1);
          expect(hit?.part).toBe("socket");
          expect(hit?.height).toBeCloseTo(0.237, 5);
        }
      expect(axisHit(all, 0, -1.025, 1, 1, 1.38)?.part).toBe("seat");
      expect(axisHit(all, 0, -1.025, 1, 1, 1.38)?.height).toBeCloseTo(0.795, 5);
      expect(axisHit(all, 0, -0.68, 1, 1)?.height).toBeLessThan(0.7);
      expect(axisHit(all, 0.043, 0.932, 2, 1)?.part).toBe("porthole");
    }
  }
  const shutter = await prepare({ cover: true, canopy: 0 });
  expect(shutter.construction.attachments.map((a) => a.id)).toEqual(["deck", "pilot", "eye"]);
  expect(axisHit(draws(shutter, await build(shutter, 0)), -1.219, 0.045, 1, 1)?.part).toBe(
    "socket.cover",
  );
}, 20000);

it("rotates each foil as one rigid panel about its pitched rail, without mirroring its partner", async () => {
  const { prepare, build } = await setup(true);
  const get = async (upperFoils: number, lowerFoils: number) => {
    const recipe = await prepare({
      upperFoils,
      lowerFoils,
      lift: -0.14,
      gear: false,
      cover: false,
    });
    return draws(recipe, await build(recipe, 0));
  };
  const shut = await get(0, 0),
    half = await get(42, 0),
    open = await get(90, 90);
  const xyz = (all: typeof shut, id: string) => {
    const owner = all.find((s) => s.part === id);
    if (!owner) throw Error(id);
    const { mesh, range } = owner;
    return Array.from(
      mesh.indices.slice(range.firstIndex, range.firstIndex + range.indexCount),
      (idx) => Array.from(mesh.positions.slice(idx * 3, idx * 3 + 3)),
    );
  };
  for (const side of ["port", "starboard"]) {
    const upper = side + ".upper",
      lower = side + ".lower";
    expect(xyz(shut, lower)).toEqual(xyz(half, lower));
    expect(xyz(shut, upper + ".hinge")).toEqual(xyz(open, upper + ".hinge"));
    for (const id of [upper, lower]) {
      // Diagonal lengths across every pair of sheet vertices catch skewed
      // deformation that bounds alone would mistake for a rotating hinge.
      const samples = [shut, half, open].map((a) => xyz(a, id));
      const distances = samples.map((rows) =>
        rows.flatMap((r, i) =>
          rows.slice(i + 1).map((q) => Math.hypot(...r.map((v, j) => v - (q[j] ?? NaN)))),
        ),
      );
      for (const row of distances.slice(1))
        expect(
          Math.max(...row.map((d, i) => Math.abs(d - (distances[0]?.[i] ?? NaN)))),
        ).toBeLessThan(1e-6);
    }
    const edge = (a: typeof shut, id: string) =>
      extents(
        a.filter((s) => s.part === id),
        1,
      );
    expect(edge(half, upper)[1] - edge(shut, upper)[1]).toBeGreaterThan(0.45);
    expect(edge(open, upper)[1] - edge(half, upper)[1]).toBeGreaterThan(0.19);
    expect(edge(open, lower)[0]).toBeGreaterThan(0);
    expect(edge(open, lower)[0]).toBeLessThan(0.15);
  }
}, 18000);

it("seats each real R2–R9 provider on the plate at mixed lengths; no substitute dome or welded shutter", async () => {
  for (let i = 2; i <= 9; i++) {
    const length = i % 2 ? 4.6 : 6.4,
      k = length / 5.47,
      portSocket = i % 2 === 0;
    const model = await eta2Gallery.build({
      droidSeries: "R" + String(i),
      domeTurn: i % 2 ? 160 : -160,
      length,
      portSocket,
      astromech: true,
      cover: true,
      canopy: 64,
      seatRibs: i + 1,
      gripSpacing: 424 + i * 9,
      seatSlide: 3 * i,
    });
    const parts = model.meshes.flatMap((mesh) =>
      (mesh.surfaces ?? []).map((range) => ({ part: range.part, mesh, range, appearance: "" })),
    );
    const resident = parts.filter((a) => a.part.startsWith("resident.astromech."));
    expect(resident.length).toBeGreaterThan(20);
    expect(parts.some((a) => a.part.startsWith("socket.cover"))).toBe(false);
    expect(parts.some((a) => a.part === "well.left.grip")).toBe(true);
    expect(parts.some((a) => a.part === "well.right.pedal")).toBe(true);
    expect(parts.filter((a) => a.part.startsWith("seat.rib"))).toHaveLength(i + 1);
    const x = (portSocket ? -1 : 1) * 1.219 * k,
      z = 0.045 * k;
    expect(axisHit(resident, x, z, 1, 1)?.height).toBeGreaterThan(1.11 * k);
    const low = Math.min(
      ...resident.map(({ mesh, range }) => {
        let y = Infinity;
        for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++)
          y = Math.min(y, mesh.positions[3 * (mesh.indices[j] ?? NaN) + 1] ?? NaN);
        return y;
      }),
    );
    expect(low).toBeCloseTo(0.237 * k, 5);
    expect(model.meshes.reduce((a, m) => a + m.indices.length / 3, 0)).toBeLessThan(20000);
  }
  for (const bad of [
    { seatRibs: 1.23 },
    { gripSpacing: 900 },
    { struts: 0 },
    { design: eta2Design },
  ])
    expect(() => decodeActis(bad)).toThrow();
  await expect(eta2Gallery.build({ droidSeries: "R1" })).rejects.toThrow();
}, 20000);
