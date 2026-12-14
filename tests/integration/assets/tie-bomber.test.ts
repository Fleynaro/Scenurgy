import { expect, it } from "vitest";
import { validateBuiltAsset, type PreparedAsset, type ProviderData } from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import gallery from "@scenurgy/star-wars-pack/gallery";
import { starWarsManifest } from "@scenurgy/star-wars-pack";
import {
  bomberAnchors,
  bomberConstruction,
  bomberDefaults,
  bomberFields,
  bomberInspection,
  bomberProvider,
  buildTieBomber,
  decodeBomberParameters,
  linkTieBomber,
  tieBomberGallery,
} from "@scenurgy/star-wars-pack/spacecraft/tie-bomber";
import { axisHit, budget, draws, extents, geometryDigest, witness } from "./starship-probes";

/** Exercise detached replay as well as the Models path. Use a separate
 * inspection digest: a new vehicle card must not rewrite historical saves. */
async function fixture() {
  const manifest = await bomberInspection();
  const digest = await canonicalHash(manifest);
  const operation = linkTieBomber({
    namespace: manifest.namespace,
    version: manifest.version,
    digest,
  }).open();
  const frame = parseDurableId("fixture:flightdeck", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    writerEpoch: 1,
    revision: 0,
    branch: parseLocalId("root", ""),
    job: parseLocalId("bomber", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    seed: parseWorldSeed(39),
    scope: { min: [-16, -16, -16], max: [16, 16, 16] } as const,
    feature: bomberProvider,
    reads: [],
    catalog: await canonicalHash(["gallery", digest]),
    dependencyFingerprint: await canonicalHash([]),
    budget,
    token,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, prepare, build, token, control };
}

it("keeps one glazed forward pressure pod, an opaque auxiliary cap and a sealed aft face in three independently fabricated meshes", async () => {
  const { prepare, build } = await fixture(),
    recipe = await prepare(),
    p = bomberDefaults;
  const pitch = p.radius * (1 + p.barrel / 100) + p.gap,
    y = p.height / 2;
  const glass = recipe.construction.slots.filter((s) => s.optical.kind === "transmissive");
  expect(glass).toHaveLength(9);
  expect(glass.every((s) => s.part.startsWith("window."))).toBe(true);
  const costs: number[] = [];
  for (const lod of [0, 1, 2]) {
    const built = await build(structuredClone(recipe), lod),
      all = draws(recipe, built);
    const measured = validateBuiltAsset(recipe, built);
    expect(measured.bytes).toBeLessThan(1_770_000);
    expect(built.geometry.length).toBeLessThanOrEqual(13);
    expect(new Set(all.map((d) => d.part))).toEqual(
      new Set(recipe.construction.lods[lod]?.exactParts),
    );
    // Probe actual indexed surfaces. Neither the camera nor nominal anchor
    // metadata can hide opaque disks inside an otherwise transparent window.
    expect(axisHit(all, 0.037, y + 0.014, 2, 1)?.part).toBe("window.centre");
    expect(axisHit(all, 0.037, y + 0.014, 2, -1, 0)?.part).toBe("window.centre");
    expect(axisHit(all, 0.037, y + 0.014, 2, -1)?.part).toBe("rear.plate");
    expect(axisHit(all, pitch + 0.011, y + 0.013, 2, 1)?.part).toBe("cap.well");
    expect(axisHit(all, pitch + 0.011, y + 0.013, 2, -1)?.part).toBe("aux.centre");
    const [base, top] = extents(all, 1);
    expect(base).toBeCloseTo(0, 5);
    expect(top).toBeCloseTo(p.height, 5);
    costs.push(measured.triangles);
    expect(geometryDigest(await build(recipe, lod))).toEqual(geometryDigest(built));
  }
  expect(costs[0]).toBeGreaterThan(2 * (costs[1] ?? 0));
  expect(costs[1]).toBeGreaterThan(2 * (costs[2] ?? 0));
});

it("preserves a real, unblocked dorsal aperture, seat, grips and stepped contacts, without inventing a seat when unfitted", async () => {
  const { prepare, build } = await fixture();
  const controls = {
    opening: 104,
    parked: true,
    hatch: 1.01,
    slide: 0.045,
    upperFold: 23,
    lowerFold: 95,
    span: 5.53,
    offset: -0.17,
  };
  const a = bomberAnchors(controls),
    r = await prepare(controls);
  expect(a.boarding).toBe(true);
  expect(a.feet).toHaveLength(2);
  expect(a.grips).toHaveLength(2);
  expect(r.construction.attachments.map((v) => v.id)).toEqual([
    "entry",
    "pilot",
    "sight",
    "leftHand",
    "rightHand",
    "foot0",
    "foot1",
  ]);
  for (const level of [0, 1, 2]) {
    const all = draws(r, await build(r, level));
    for (const [x, , z] of a.feet) expect(axisHit(all, x, z, 1, -1)?.height).toBeCloseTo(0, 5);
    if (level < 2) {
      for (const x of [-0.12, 0.001, 0.12]) {
        const hit = axisHit(all, x, -0.1, 1, 1);
        expect(hit?.part).toBe("chair");
        expect(hit?.height).toBeCloseTo(a.seat?.[1] ?? 0, 5);
      }
    }
  }
  expect(bomberAnchors({ ...controls, opening: 89 }).boarding).toBe(false);
  const closed = await prepare({ opening: 0 });
  expect(axisHit(draws(closed, await build(closed, 0)), 0.01, 0.01, 1, 1)?.part).toMatch(/^lid/);
  const cold = bomberConstruction({ opening: 108, interior: false });
  expect(cold.parts.some((v) => v.id === "chair")).toBe(false);
  expect(cold.attachments).toHaveLength(0);
});

it("combines independent size, fold, cap and seam extremes within the shared budget; rejects bad controls and stale editions", async () => {
  const { prepare, build, operation, token, control } = await fixture();
  for (const limit of ["min", "max"] as const) {
    const values = Object.fromEntries(
      bomberFields.map((f) => [f.key, f.kind === "range" ? f[limit] : limit === "max"]),
    );
    const r = await prepare(values);
    for (const lod of [0, 1, 2]) {
      const b = await build(r, lod);
      const report = validateBuiltAsset(r, b);
      expect(report.triangles).toBeLessThan([29001, 12401, 4901][lod] ?? 0);
      expect(report.bounds?.min[1]).toBeCloseTo(0, 5);
    }
  }
  for (const wrong of [
    { opening: 111 },
    { barrel: NaN },
    { vents: 7.25 },
    { height: 4.1 },
    { style: "hull" },
    { design: "star-wars:tie-ln-v1" },
  ])
    expect(() => decodeBomberParameters(wrong)).toThrow();
  const prepared = await prepare({
    strips: 15,
    vents: 11,
    lowerFold: 18,
    upperFold: 93,
    spine: 0,
    extension: 2.57,
    chin: false,
    clasps: false,
  });
  expect(prepared.construction.parts.some((s) => s.id === "cap.grille10")).toBe(true);
  expect(prepared.construction.parts.some((s) => s.id === "aux.chin" || s.id === "cap.left")).toBe(
    false,
  );
  expect(
    await operation.build({ prepared, level: 0, token, budget: { ...budget, work: 1 } }, control),
  ).toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
  await expect(buildTieBomber(3)).rejects.toThrow();
});

it("registers one parameterised Models card without mutating installed World symbols and keeps the pilot eye on the shared seat", async () => {
  expect(gallery.filter((c) => c.id === tieBomberGallery.id)).toHaveLength(1);
  expect(starWarsManifest.symbols.some((s) => s.id === bomberProvider)).toBe(false);
  const card = tieBomberGallery,
    defaults = card.presets[0]?.values;
  expect(defaults).toBeDefined();
  const fields = new Set(card.fields.map((f) => f.key));
  expect(fields.size).toBeGreaterThan(60);
  for (const { values } of card.presets) expect(new Set(Object.keys(values))).toEqual(fields);
  const pilot = await card.build({ ...defaults, lod: "near", view: "pilot", slide: -0.047 });
  expect(pilot.stage?.camera?.slice(0, 3)).toEqual(bomberAnchors({ slide: -0.047 }).eye);
  expect(pilot.stage?.lights).toHaveLength(2);
  const model = await card.build({ ...defaults, lod: "near", view: "hull" });
  expect(model.stage?.lights ?? []).toHaveLength(0);
  expect(model.stage?.profile).toBe("orbit");
  expect(model.meshes.every((m) => !m.colors)).toBe(true);
  const deck = await card.build({ ...defaults, lod: "mid", view: "hull", parked: true });
  expect(deck.stage?.profile).toBe("deck");
});

it("keeps independently folded wing tips in frame across narrow, long and offset combinations", async () => {
  const card = tieBomberGallery;
  for (const change of [
    { upperFold: 10, lowerFold: 98, height: 4.6, span: 8.4, chord: 7.97, taper: 43, barrel: 112 },
    {
      lowerFold: 14,
      upperFold: 73,
      height: 7,
      span: 5.05,
      chord: 4.5,
      opening: 97,
      extension: 3.35,
      gap: 0.91,
    },
    { interior: false, view: "seat", taper: 57, span: 7.91, gap: 0.32 },
    { view: "pilot", lod: "far", upperFold: 63, lowerFold: 22, centreBand: 1.83, opening: 109 },
  ]) {
    const m = await card.build({ ...card.presets[0]?.values, ...change });
    if (!m.stage?.camera) throw Error("Expected a physical exterior view");
    const [x, y, z, tx, ty, tz, fov] = m.stage.camera;
    // Resolve the camera independently, then project every emitted vertex.
    // A conservative 5% margin also catches a fallback to the fighter origin.
    const yaw = Math.atan2(x - tx, z - tz),
      pitch = Math.atan2(y - ty, Math.hypot(x - tx, z - tz));
    let max = 0;
    for (const { positions: a } of m.meshes) {
      for (let i = 0; i < a.length; i += 3) {
        const dx = (a[i] ?? NaN) - x,
          dy = (a[i + 1] ?? NaN) - y,
          dz = (a[i + 2] ?? NaN) - z;
        const right = dx * Math.cos(yaw) - dz * Math.sin(yaw),
          along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        const top = dy * Math.cos(pitch) - along * Math.sin(pitch),
          depth = -along * Math.cos(pitch) - dy * Math.sin(pitch);
        if (depth <= 0) throw Error("Camera entered the projected asset");
        max = Math.max(
          max,
          Math.max(Math.abs(top), (Math.abs(right) * 9) / 16) / (depth * Math.tan(fov / 2)),
        );
      }
    }
    expect(max).toBeLessThan(0.95);
  }
});

it("builds every editable example at each independent geometry level", async () => {
  const card = tieBomberGallery;
  for (const preset of card.presets) {
    let last = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const m = await card.build({ ...preset.values, lod });
      const triangles = m.meshes.reduce((n, mesh) => n + mesh.indices.length / 3, 0);
      expect(triangles).toBeLessThan(last);
      expect(triangles).toBeGreaterThan(2000);
      last = triangles;
    }
  }
}, 15000);
