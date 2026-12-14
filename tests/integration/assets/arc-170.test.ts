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
  decodeArc170Parameters,
  arc170Anchors,
  linkArc170,
  arc170Provider,
  arc170Gallery,
  arc170InspectionManifest,
  arc170Construction,
  arc170Defaults,
} from "@scenurgy/star-wars-pack/spacecraft/arc-170";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** Isolated real provider registry: no registration against the historical World lock. */
async function rig() {
  const manifest = await arc170InspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkArc170(pin)]).open(
    "star-wars:Starfighter",
    arc170Provider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:arc170", ""),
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
    feature: "gallery/arc170",
    seed: parseWorldSeed(416),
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
it("resolves exactly two forward eye ports and the aft optical blister without adding a third occupant", async () => {
  const { prepare, build } = await rig(),
    recipe = await prepare(),
    a = arc170Anchors(),
    costs: number[] = [];
  expect(a.stations).toHaveLength(2);
  expect(recipe.construction.attachments.map((v) => v.id)).toEqual([
    "astromech",
    "pilot.seat",
    "pilot.eye",
    "navigator.seat",
    "navigator.eye",
  ]);
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(recipe), level),
      all = draws(recipe, built);
    const stats = validateBuiltAsset(recipe, built);
    expect(stats.bytes).toBeLessThan(2100000);
    expect(built.geometry.length).toBeLessThanOrEqual(15);
    expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
    expect(new Set(all.map((d) => d.part))).toEqual(
      new Set(recipe.construction.lods[level]?.exactParts),
    );
    // The tilted aft antenna end cap projects approximately four millimetres beyond its centre.
    expect(extents(all, 2)[0]).toBeCloseTo(-7.254, 3);
    expect(extents(all, 2)[1]).toBeCloseTo(7.25, 5);
    for (const { id, eye } of a.stations) {
      const [x, y, z] = eye.position;
      expect(axisHit(all, x, y, 2, -1, z)?.part).toBe(id + ".hood");
      expect(all.some((part) => part.part === id + ".pad")).toBe(level < 2);
      expect(recipe.construction.slots.find((s) => s.part === id + ".hood")?.optical).toMatchObject(
        { kind: "transmissive" },
      );
    }
    expect(all.some((v) => v.part === "utility.hood")).toBe(true);
    expect(axisHit(all, 0, a.astromech.position[2], 1, 1)?.part).toBe("well");
    costs.push(triangleCount(built));
  }
  expect(costs[1]).toBeLessThan(costs[0] ?? 0);
  expect(costs[2]).toBeLessThan(costs[1] ?? 0);
});
it("releases either seat independently and opens a clear path from above, also with a scaled hull", async () => {
  const { prepare, build } = await rig();
  for (const canopy of [0, 104])
    for (const aftCanopy of [0, 104]) {
      const patch = { canopy, aftCanopy, slide: 0.15, aftSlide: -0.08, length: 16.4, gear: true },
        a = arc170Anchors(patch),
        r = await prepare(patch),
        model = draws(r, await build(r, 0));
      for (const { id, seat } of a.stations) {
        const open = id === "pilot" ? canopy : aftCanopy;
        const hit = axisHit(model, 0, seat.position[2], 1, 1);
        if (open) {
          expect(hit?.part).toBe(id + ".pad");
          expect(hit?.height).toBeCloseTo(seat.position[1], 5);
        } else expect(hit?.part.startsWith(id + ".hood")).toBe(true);
      }
      for (const pad of a.pads)
        expect(axisHit(model, pad.position[0], pad.position[2], 1, -1)).toMatchObject({
          part: pad.id,
          height: 0,
        });
      expect(axisHit(model, 0, a.astromech.position[2], 1, 1)?.height).toBeCloseTo(
        a.astromech.position[1],
        5,
      );
    }
  const bare = arc170Construction({ ...arc170Defaults, interior: false });
  expect(bare.attachments.map((v) => v.id)).toEqual(["astromech"]);
  expect(bare.attachments[0]).toMatchObject({
    contract: "star-wars:hand.deckMount",
    version: 1,
    required: false,
  });
  expect(bare.parts.some((v) => v.id.endsWith(".pad"))).toBe(false);
});
it("counter-rotates four leaves about the nacelles without resizing or tilting the main planes", async () => {
  const { prepare, build } = await rig();
  for (const foilAngle of [0, 17.5, 38]) {
    const r = await prepare({ foilAngle, gear: true }),
      all = draws(r, await build(r, 0));
    for (const d of ["port", "starboard"]) {
      const wing = d + ".wing",
        y = (id: string) =>
          extents(
            all.filter((v) => v.part === id),
            1,
          ),
        [low, high] = y(wing);
      expect(high - low).toBeCloseTo(0.17, 5);
      const [lower] = y(wing + ".lower"),
        [, upper] = y(wing + ".upper");
      expect(lower).toBeGreaterThan(0);
      expect(upper - high).toBeCloseTo(low - lower, 5);
      expect(upper - high).toBeCloseTo(
        0.76 * 1.18 +
          Math.sin((foilAngle * Math.PI) / 180) * 0.889 * (11.3 - 2.8 - 1.18 * 0.69) * 0.67 +
          0.038 * Math.cos((foilAngle * Math.PI) / 180) -
          0.085,
        4,
      );
    }
  }
});
it("keeps the independent chassis below the rim and its crown visible, including atypical scales and head yaw", async () => {
  const card = cards.find((c) => c.id === "arc-170");
  if (!card) throw Error("Not in Models");
  const height = 2.43;
  for (let i = 2; i <= 9; i++) {
    const length = i % 2 === 0 ? 13 : 17,
      k = length / 14.5;
    const common = {
      length,
      stance: height,
      droidSeries: "R" + String(i),
      domeTurn: i % 2 === 0 ? -160 : 160,
      gear: i % 3 === 0,
    };
    const a = arc170Anchors({ length, stance: height });
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(
        checkedGalleryValues(card, { ...card.presets[0]?.values, ...common, lod }),
      );
      const resident = model.meshes.filter((m) => m.part.startsWith("resident."));
      expect(resident.length).toBeGreaterThan(0);
      expect(model.stage?.profile).toBe(common.gear ? "deck" : "orbit");
      expect(
        model.meshes.some((m) => m.surfaces?.some((r) => r.part === "port.ledge.collar")),
      ).toBe(true);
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
              Math.hypot(m.positions[j] ?? NaN, (m.positions[j + 2] ?? NaN) - a.lip.position[2]),
            );
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          maxX = Math.max(maxX, Math.abs(m.positions[j] ?? NaN));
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
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part.endsWith(".ledge.collar")))).toBe(
    false,
  );
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part === "well"))).toBe(true);
}, 30000);
it("transfers every preset and mixed boundary edits through the gallery without imposing a paint style", async () => {
  for (const preset of arc170Gallery.presets)
    for (const lod of ["near", "mid", "far"]) {
      const model = await arc170Gallery.build({ ...preset.values, lod });
      expect(model.meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(46000);
    }
  for (const side of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      arc170Gallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[side]]] : [])),
    );
    const model = await arc170Gallery.build({
      ...patch,
      gear: true,
      canopy: 53.5,
      astromech: false,
      markings: true,
    });
    expect(model.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
  }
  const { build, prepare } = await rig();
  const a = await prepare({ vanes: 4, stripe: 44 }),
    b = await prepare({
      vanes: 4,
      stripe: 44,
      polish: 100,
      wear: 0,
      squadron: 0x187845,
      panelLights: 0,
    });
  expect(geometryDigest(await build(a, 0))).toBe(geometryDigest(await build(b, 0)));
}, 30000);
it("rejects unsafe edits, missing levels, and under-budget output", async () => {
  for (const p of [
    { vanes: 3.5 },
    { radius: 1 },
    { beam: NaN },
    { interior: 0 },
    { shipStyle: "Gold" },
    { design: "other" },
  ])
    expect(() => decodeArc170Parameters(p)).toThrow();
  await expect(arc170Gallery.build({ droidSeries: "R1" })).rejects.toThrow();
  const { op, control, token, prepare } = await rig(),
    r = await prepare();
  expect(
    (await op.build({ prepared: r, level: 0, token, budget: { ...budget, triangles: 1 } }, control))
      .kind,
  ).toBe("Unknown");
  expect((await op.build({ prepared: r, level: 4, token, budget }, control)).kind).toBe("Unknown");
});

it("leaves the full rectangular lift path clear on either side of the empty well", async () => {
  const { prepare, build } = await rig();
  const patch = { retainer: false, beam: 1.21, aftCanopy: 104, canopy: 84, foilAngle: 32.5 };
  const r = await prepare(patch),
    anchor = arc170Anchors(patch);
  const [x, y, z] = anchor.astromech.position;
  for (const lod of [0, 1, 2]) {
    const all = draws(r, await build(r, lod));
    for (const u of [-0.43, 0, 0.43])
      for (const v of [-0.307, 0, 0.307]) {
        const floor = axisHit(all, x + u, z + v, 1, 1);
        expect(floor?.part).toBe("well");
        expect(floor?.height).toBeCloseTo(y, 5);
      }
  }
});
it("routes the two independently set seating rails and never adds seats when the service dome is present", () => {
  const baseline = arc170Anchors(),
    edited = arc170Anchors({ slide: 0.14, aftSlide: -0.07, foilAngle: 23 });
  const delta = edited.stations.map(
    (s, i) => s.eye.position[2] - (baseline.stations[i]?.eye.position[2] ?? NaN),
  );
  expect(delta[0]).toBeCloseTo(0.14, 5);
  expect(delta[1]).toBeCloseTo(-0.07, 5);
  expect(edited.astromech).toEqual(baseline.astromech);
  expect(edited.astromech.position[2]).toBeLessThan(
    edited.stations[1]?.eye.position[2] ?? -Infinity,
  );
  expect(arc170Anchors({ interior: false }).stations).toHaveLength(0);
});
