import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  type PreparedAsset,
  type ProviderData,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsSetting } from "@scenurgy/star-wars-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeDelta7Parameters,
  delta7Anchors,
  linkDelta7,
  delta7Provider,
  delta7Gallery,
  delta7InspectionManifest,
  delta7Construction,
  delta7Defaults,
} from "@scenurgy/star-wars-pack/spacecraft/delta-7";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  section,
  triangleCount,
  witness,
} from "./starship-probes";

/** Isolated real provider registry: no registration against the historical World lock. */
async function rig() {
  const manifest = await delta7InspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkDelta7(pin)]).open(
    "star-wars:Starfighter",
    delta7Provider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:delta7", ""),
    token = {
      world: frame,
      timeline: frame,
      session: frame,
      writerEpoch: 1,
      revision: 0,
      branch: parseLocalId("root", ""),
      job: parseLocalId("review", ""),
    };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "gallery/delta7",
    seed: parseWorldSeed(407),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, 0, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await op.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await op.build({ prepared, level, token, budget }, control));
  return { prepare, build, token, control, op };
}
it("binds every drawn surface and retains both separate engine outlets and a through canopy at three LODs", async () => {
  const { prepare, build } = await rig(),
    recipe = await prepare(),
    anchors = delta7Anchors(),
    eye = anchors.eye?.position;
  if (!eye) throw Error("No pilot station");
  const costs: number[] = [];
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(recipe), level),
      all = draws(recipe, built);
    const stats = validateBuiltAsset(recipe, built);
    expect(stats.bytes).toBeLessThan(1_400_000);
    expect(built.geometry.length).toBeLessThanOrEqual(15);
    expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
    expect(new Set(all.map((d) => d.part))).toEqual(
      new Set(recipe.construction.lods[level]?.exactParts),
    );
    expect(extents(all, 2)).toEqual([-4, 4]);
    expect(section(all, 3.5)).toHaveLength(1);
    expect(
      section(
        all.filter((a) => a.part.endsWith(".engine.lip")),
        -3.51,
      ),
    ).toHaveLength(2);
    expect(axisHit(all, eye[0], eye[1], 2, -1, eye[2])?.part).toBe("canopy");
    expect(all.some((a) => a.part === "pilot.pad")).toBe(level < 2);
    expect(axisHit(all, -1.105, -1.07, 1, 1)?.part).toBe("well");
    costs.push(triangleCount(built));
  }
  expect(costs[1]).toBeLessThan(costs[0] ?? 0);
  expect(costs[2]).toBeLessThan(costs[1] ?? 0);
  expect(recipe.construction.slots.find((s) => s.part === "canopy")?.optical).toMatchObject({
    kind: "transmissive",
  });
});
it("moves roof, cabin pad and deck mount independently; the opened above-seat path is unobstructed", async () => {
  const { build, prepare } = await rig(),
    stroke = { length: 9.23, stance: 1.41, gear: true, canopy: 100, slide: 0.1, central: true };
  const r = await prepare(stroke),
    a = delta7Anchors(stroke);
  const model = draws(r, await build(r, 0));
  expect(a.pads).toHaveLength(3);
  for (const pad of a.pads)
    expect(axisHit(model, pad.position[0], pad.position[2], 1, -1)).toMatchObject({
      part: pad.id,
      height: 0,
    });
  if (!a.seat) throw Error("No seat");
  expect(axisHit(model, 0, a.seat.position[2], 1, 1)?.part).toBe("pilot.pad");
  expect(axisHit(model, 0, a.astromech.position[2], 1, 1)?.height).toBeCloseTo(
    a.astromech.position[1],
    5,
  );
  expect(r.construction.attachments.map((v) => v.id)).toEqual(["deck", "astromech", "seat", "eye"]);
  const bare = delta7Construction({ ...delta7Defaults, interior: false });
  expect(bare.attachments.map((v) => v.id)).toEqual(["astromech"]);
  expect(bare.parts.some((v) => v.id.startsWith("pilot"))).toBe(false);
  expect(bare.attachments[0]).toMatchObject({
    contract: "star-wars:hand.deckMount",
    version: 1,
    required: false,
  });
});
it("keeps the independent chassis below the rim and its crown visible, including atypical scales and head yaw", async () => {
  const card = cards.find((c) => c.id === "delta-7");
  if (!card) throw Error("Not in Models");
  const height = 1.34;
  for (let i = 2; i <= 9; i++) {
    const length = i % 2 === 0 ? 7 : 10,
      k = length / 8;
    const central = i % 3 === 0;
    const common = {
      central,
      length,
      stance: height,
      droidSeries: "R" + String(i),
      domeTurn: i % 2 === 0 ? -160 : 160,
      gear: i % 3 === 0,
    };
    const a = delta7Anchors({ length, stance: height, central });
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(
        checkedGalleryValues(card, { ...card.presets[0]?.values, ...common, lod }),
      );
      const resident = model.meshes.filter((m) => m.part.startsWith("resident."));
      expect(resident.length).toBeGreaterThan(0);
      expect(model.stage?.profile).toBe(common.gear ? "deck" : "orbit");
      expect(model.meshes.some((m) => m.surfaces?.some((r) => r.part === "port.wall.collar"))).toBe(
        true,
      );
      let collarRadius = 0;
      let minY = Infinity,
        maxY = -Infinity,
        maxX = 0,
        maxZ = 0;
      for (const m of resident) {
        expect(m.surfaces?.every((r) => r.part.startsWith("resident.astromech."))).toBe(true);
        for (let j = 0; j < m.positions.length; j += 3) {
          const y = m.positions[j + 1] ?? NaN;
          if (y >= a.lip.position[1] + 0.074 * k)
            collarRadius = Math.max(
              collarRadius,
              Math.hypot(
                (m.positions[j] ?? NaN) - a.lip.position[0],
                (m.positions[j + 2] ?? NaN) - a.lip.position[2],
              ),
            );
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          maxX = Math.max(maxX, Math.abs((m.positions[j] ?? NaN) - a.lip.position[0]));
          maxZ = Math.max(maxZ, Math.abs((m.positions[j + 2] ?? NaN) - a.lip.position[2]));
        }
      }
      // Even the coarsest 3-sector cheek has 270 mm tangent clearance.
      expect(collarRadius).toBeLessThan(0.27 * k);
      expect(minY).toBeCloseTo(a.astromech.position[1], 5);
      expect(maxY - a.lip.position[1]).toBeGreaterThan(0.246 * k);
      expect(maxX).toBeLessThan(0.435 * k);
      expect(maxZ).toBeLessThan(0.31 * k);
      expect(model.facts).toMatchObject({ "Resident supports": 2 });
    }
  }
  const empty = await card.build({ ...card.presets[0]?.values, astromech: false });
  expect(empty.meshes.some((m) => m.part.startsWith("resident."))).toBe(false);
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part.endsWith(".collar")))).toBe(false);
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part === "well"))).toBe(true);
}, 30000);
it("transfers every preset and mixed boundary edits through the gallery without imposing a paint style", async () => {
  for (const preset of delta7Gallery.presets)
    for (const lod of ["near", "mid", "far"]) {
      const model = await delta7Gallery.build({ ...preset.values, lod });
      expect(model.meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(24000);
    }
  for (const side of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      delta7Gallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[side]]] : [])),
    );
    const model = await delta7Gallery.build({
      ...patch,
      gear: true,
      canopy: 53.5,
      astromech: false,
      markings: true,
    });
    expect(model.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
  }
  const { build, prepare } = await rig();
  const a = await prepare({ grilles: 6, stripe: 51 }),
    b = await prepare({
      grilles: 6,
      stripe: 51,
      polish: 100,
      wear: 0,
      squadron: 0x187845,
      panelLights: 0,
    });
  expect(geometryDigest(await build(a, 0))).toBe(geometryDigest(await build(b, 0)));
}, 30000);
it("rejects unsafe edits, missing levels, and under-budget output", async () => {
  for (const p of [
    { grilles: 6.5 },
    { radius: 1 },
    { tip: NaN },
    { interior: 0 },
    { shipStyle: "Scarlet" },
    { design: "other" },
  ])
    expect(() => decodeDelta7Parameters(p)).toThrow();
  await expect(delta7Gallery.build({ droidSeries: "R1" })).rejects.toThrow();
  const { op, control, token, prepare } = await rig(),
    r = await prepare();
  expect(
    (await op.build({ prepared: r, level: 0, token, budget: { ...budget, triangles: 1 } }, control))
      .kind,
  ).toBe("Unknown");
  expect((await op.build({ prepared: r, level: 4, token, budget }, control)).kind).toBe("Unknown");
});

/** Use actual intersections, not the declared bounding box or port alone.
 * Include corners of the foot path, both shoulder positions and centre. */
it("leaves a full-depth rectangular open path, with a real underside below the deck, in BOTH positions", async () => {
  const { prepare, build } = await rig();
  for (const central of [true, false])
    for (const socketZ of [-1.15, -1]) {
      const patch = {
        central,
        socketZ,
        retainer: false,
        span: 4.74,
        edge: 0.093,
        spacing: 1.7,
        radius: 0.38,
        markings: true,
      };
      const anchors = delta7Anchors(patch),
        [cx, fy, cz] = anchors.astromech.position;
      expect(cx).toBe(central ? 0 : -1.105);
      const recipe = await prepare(patch);
      for (const level of [0, 1, 2]) {
        const all = draws(recipe, await build(recipe, level));
        for (const x of [-0.431, -0.31, 0, 0.31, 0.431])
          for (const z of [-0.306, -0.175, 0, 0.175, 0.306]) {
            const fromTop = axisHit(all, cx + x, cz + z, 1, 1);
            expect(fromTop?.part).toBe("well");
            expect(fromTop?.height).toBeCloseTo(fy, 5);
            const bottom = axisHit(all, cx + x, cz + z, 1, -1);
            expect(bottom?.part).toMatch(/skirt$|access$|slot[0-9]+$/u);
            expect(bottom?.height).toBeLessThan(fy);
          }
      }
    }
}, 30000);
it("lifts glass completely clear across the pilot station rather than hiding it when opened", async () => {
  const { prepare, build } = await rig();
  for (const canopy of [0, 100]) {
    const r = await prepare({ canopy, slide: -0.09, rise: 0.51, frame: 125 });
    for (const level of [0, 1, 2]) {
      const all = draws(r, await build(r, level));
      const moving = all.filter((a) => a.part === "canopy");
      expect(extents(moving, 0)[0]).toBeGreaterThan(canopy === 0 ? -0.48 : 0.44);
      for (const x of [-0.161, 0, 0.161])
        for (const z of [-2.722, -2.62]) {
          const hit = axisHit(all, x, z, 1, 1);
          expect(hit?.part).toBe(canopy === 0 ? "canopy" : level < 2 ? "pilot.pad" : "tub");
        }
    }
  }
});
