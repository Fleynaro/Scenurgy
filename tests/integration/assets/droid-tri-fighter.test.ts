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
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet } from "../../../apps/client/games/space/fleet";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeTriParameters,
  linkTriFighter,
  triProvider,
  triGallery,
  triInspectionManifest,
} from "@scenurgy/star-wars-pack/spacecraft/droid-tri-fighter";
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
  const manifest = await triInspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkTriFighter(pin)]).open(
    "star-wars:Starfighter",
    triProvider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:tri", ""),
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
    feature: "gallery/tri",
    seed: parseWorldSeed(416),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, -16, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await op.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await op.build({ prepared, level, token, budget }, control));
  return { prepare, build, token, control, op };
}
it("replays all arches, three open drives and the unoccupied core at every distance", async () => {
  const { prepare, build } = await rig(),
    p = await prepare(),
    costs: number[] = [];
  expect(p.construction.attachments).toEqual([]);
  expect(p.construction.colliders).toHaveLength(23);
  for (const level of [0, 1, 2]) {
    const result = await build(structuredClone(p), level),
      parts = draws(p, result);
    const stats = validateBuiltAsset(p, result);
    expect(stats.bytes).toBeLessThan(2600000);
    expect(result.geometry.length).toBeLessThanOrEqual(12);
    expect(new Set(parts.map((x) => x.part))).toEqual(
      new Set(p.construction.lods[level]?.exactParts),
    );
    expect(geometryDigest(await build(p, level))).toEqual(geometryDigest(result));
    const [back, bow] = extents(parts, 2);
    expect(back).toBeCloseTo(-2.7, 4);
    expect(bow).toBeCloseTo(2.7, 2);
    const k = 5.4 / 740;
    for (const [i, id] of ["dorsal", "starboard", "port"].entries()) {
      const a = (i * 2 * Math.PI) / 3,
        x = 72.7 * k * Math.sin(a),
        y = 72.7 * k * Math.cos(a);
      expect(axisHit(parts, x + 0.0001, y, 2, -1)?.part).toBe(id + ".drive.eye");
      expect(
        axisHit(parts, 140 * k * Math.sin(a), 140 * k * Math.cos(a), 2, 1)?.part.startsWith(id),
      ).toBe(true);
    }
    expect(axisHit(parts, 0.001, 0.001, 2, 1)?.part).toBe(level === 0 ? "nose.dot" : "nose.tip");
    costs.push(triangleCount(result));
  }
  expect(costs[0]).toBeGreaterThan(costs[1] ?? 0);
  expect(costs[1]).toBeGreaterThan(costs[2] ?? 0);
});
it("allows compact and wide compound edits without changing detail-independent owners", async () => {
  const { prepare, op, control, token } = await rig();
  for (const pin of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      triGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[pin]]] : [])),
    );
    const prepared = await prepare(patch);
    const counts: number[] = [];
    for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
      const result = witness(
        await op.build({ prepared, level: 0, budget, token, geometryQuality }, control),
      );
      expect(new Set(draws(prepared, result).map((x) => x.part))).toEqual(
        new Set(prepared.construction.lods[0]?.exactParts),
      );
      counts.push(triangleCount(result));
    }
    expect(new Set(counts).size).toBe(4);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
  }
}, 30000);
it("uses the actual gallery pose and light owners for every editable preset", async () => {
  const card = cards.find((row) => row.id === "droid-tri-fighter");
  if (!card) throw Error("not registered");
  for (const preset of card.presets)
    for (const lod of ["near", "mid", "far"] as const) {
      const model = await card.build(
        checkedGalleryValues(card, { ...preset.values, lod, destructible: true }),
      );
      expect(model.stage?.profile).toBe("orbit");
      const parts = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map((x) => x.part) ?? [m.part]),
      );
      const joints = model.mechanisms?.controls;
      expect(joints?.map((j) => j.id)).toEqual(
        lod === "far" ? ["roll", "rotor"] : ["roll", "rotor", "fans"],
      );
      for (const joint of joints ?? [])
        for (const output of joint.outputs) expect(parts.has(output.part)).toBe(true);
      const lights = model.emissionControls;
      expect(lights?.map((c) => c.path)).toEqual([["engines"], ["mask"]]);
      for (const lamp of lights ?? [])
        for (const part of lamp.parts) expect(parts.has(part)).toBe(true);
      expect(lights?.[0]?.initial).toBe(Number(preset.values.driveLight) / 100);
      expect(model.fracture?.components.find((x) => x.part === "core")).toMatchObject({
        solid: true,
        structure: "root",
      });
      expect(
        model.fracture?.components.find((x) => x.part === "dorsal.drive.hood")?.solid,
      ).toBeFalsy();
    }
}, 30000);
it("keeps all four game effects on visible trim and never mounts a pilot", async () => {
  const id = "droid-tri-fighter",
    key = "star-wars/" + id;
  for (const lod of ["near", "mid", "far"] as const) {
    const a = await buildFlight(id, { lod });
    expect(a.pilot).toBeUndefined();
    expect(a.exhausts).toHaveLength(3);
    expect(a.groups.map((g) => [g.id, g.anchors.length])).toEqual([
      ["all", 4],
      ["axial", 1],
      ["crescents", 3],
    ]);
    for (const tip of a.groups[2]?.anchors ?? [])
      expect(Math.hypot(tip[0], tip[1])).toBeGreaterThan(1);
  }
  const pilot = { model: key, values: { lancets: false, driveLight: 0 } };
  const fleet = await buildFleet({
    pilot,
    contacts: [{ model: key }],
    quality: "eco",
    materials: "standard",
    seed: 81,
  });
  expect(fleet.pilot).toBeUndefined();
  expect(fleet.ships[0]?.groups?.map((g) => g.id)).toEqual(["axial"]);
  expect(fleet.ships[0]?.engines[0]?.initial).toBe(0);
  expect(fleet.ships[1]?.groups).toBeUndefined();
});
it("rejects unknown controls, bad replay requests and underfunded builds", async () => {
  for (const edit of [
    { length: NaN },
    { combs: 7.5 },
    { teeth: 8 },
    { fins: 1 },
    { cockpit: true },
    { design: "other" },
  ])
    expect(() => decodeTriParameters(edit)).toThrow();
  const { prepare, op, token, control } = await rig(),
    prepared = await prepare();
  expect(
    (await op.build({ prepared, level: 0, token, budget: { ...budget, triangles: 1 } }, control))
      .kind,
  ).toBe("Unknown");
  expect((await op.build({ prepared, level: 4, token, budget }, control)).kind).toBe("Unknown");
});
