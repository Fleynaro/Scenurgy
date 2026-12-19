import { compileRigidStroke } from "@scenurgy/asset-sdk/mechanisms";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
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
  decodeArrowParameters,
  linkArrow,
  arrowProvider,
  arrowGallery,
  arrowInspectionManifest,
} from "@scenurgy/star-wars-pack/spacecraft/a-wing";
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
  const manifest = await arrowInspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkArrow(pin)]).open(
    "star-wars:Starfighter",
    arrowProvider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:arrow", ""),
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
    feature: "gallery/arrow",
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
it("draws a 6.9 m fork, two hollow collars, four fins and real seat at each LOD", async () => {
  const { prepare, build } = await rig(),
    p = await prepare(),
    counts: number[] = [];
  expect(p.construction.attachments.map((port) => port.id)).toEqual(["seat", "eye"]);
  for (const level of [0, 1, 2]) {
    const result = await build(structuredClone(p), level),
      parts = draws(p, result);
    expect(validateBuiltAsset(p, result).bytes).toBeLessThan(3600000);
    expect(new Set(parts.map((x) => x.part))).toEqual(
      new Set(p.construction.lods[level]?.exactParts),
    );
    expect(geometryDigest(await build(p, level))).toEqual(geometryDigest(result));
    expect(result.geometry.length).toBeLessThanOrEqual(13);
    const [back, tip] = extents(parts, 2);
    expect(tip - back).toBeCloseTo(6.9, 4);
    expect(axisHit(parts, 0, 3.3, 1, 1)).toBeUndefined();
    for (const [d, side] of [
      [-1, "port"],
      [1, "starboard"],
    ] as const) {
      expect(axisHit(parts, d * 0.12, 3.3, 1, 1)?.part).toBe(side + ".tip");
      expect(
        extents(
          parts.filter((x) => x.part === side + ".upper"),
          1,
        )[1],
      ).toBeGreaterThan(3.22);
      expect(
        extents(
          parts.filter((x) => x.part === side + ".lower"),
          1,
        )[0],
      ).toBeLessThan(0.84);
      expect(axisHit(parts, d * 1.18, 1.925, 2, -1)?.part).toBe(side + ".light");
      expect(axisHit(parts, d * 0.347, 2.101, 2, -1)?.part).toBe(side + ".upper.lamp");
      expect(axisHit(parts, d * 0.347, 1.739, 2, -1)?.part).toBe(side + ".lower.lamp");
    }
    expect(axisHit(parts, 0.021, -0.047, 1, 1)?.part).toBe("canopy");
    expect(axisHit(parts, 0.021, -0.047, 1, 1, 2.317)?.part).toBe("pilot.pad");
    counts.push(triangleCount(result));
  }
  expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
  expect(counts[1]).toBeGreaterThan(counts[2] ?? 0);
}, 30000);
it("opens the actual canopy clear of the eye and stands on three shoes, not fins", async () => {
  const { prepare, build } = await rig();
  for (const q of [{}, { stance: 1.36, span: 112, skirt: 109, cant: 0, foot: 0.39, slide: -42 }]) {
    const p = await prepare({ ...q, park: 100, canopy: 86 });
    expect(p.construction.attachments.map((a) => a.id)).toContain("deck");
    for (const level of [0, 1, 2]) {
      const parts = draws(p, await build(p, level));
      expect(axisHit(parts, 0.022, -0.054, 1, 1)?.part).toBe("pilot.pad");
      for (const foot of ["fore", "port.aft", "starboard.aft"]) {
        expect(
          extents(
            parts.filter((x) => x.part === foot + ".leg.shoe"),
            1,
          )[0],
        ).toBeCloseTo(0, 5);
      }
      expect(
        extents(
          parts.filter((x) => !x.part.endsWith(".shoe")),
          1,
        )[0],
      ).toBeGreaterThan(0.005);
    }
  }
}, 30000);
it("sweeps the three real gear assemblies through the stroke from custom starting poses", async () => {
  const card = cards.find((x) => x.id === "a-wing");
  if (!card) throw Error("No Models card");
  for (const park of [0, 47, 91, 100]) {
    const values = checkedGalleryValues(card, {
      ...card.presets[0]?.values,
      park,
      skirt: 109,
      stance: 1.36,
      canopy: 53,
      foot: 0.39,
    });
    const model = await card.build(values);
    const hold = bindMechanisms(model);
    expect(hold.stage?.profile).toBe(park === 100 ? "deck" : "orbit");
    const controls = model.mechanisms?.controls;
    if (!controls) throw Error("No A-wing controls");
    expect(controls.map((x) => x.id)).toEqual(["park", "hatch"]);
    const [c, hatch] = controls;
    if (!c || !hatch) throw Error("No gear or canopy");
    expect(c.initial).toBe(park / 100);
    expect(model.motionParents?.map((link) => link.part)).toEqual(
      hatch.outputs.map((op) => op.part),
    );
    const found = new Set<string>();
    for (const mesh of model.meshes) {
      for (const range of mesh.surfaces ?? []) {
        if (!/\.leg(\.|$)/u.test(range.part)) continue;
        const ops = c.outputs.filter((item) => item.part === range.part);
        const sweep = compileRigidStroke(ops, c.initial);
        if (!sweep) throw Error("Missing sweep: " + range.part);
        let low = Infinity;
        for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++) {
          const i = 3 * (mesh.indices[j] ?? NaN),
            a = mesh.positions;
          low = Math.min(low, sweep([a[i] ?? NaN, a[i + 1] ?? NaN, a[i + 2] ?? NaN]).min[1]);
        }
        expect(low, range.part).toBeGreaterThan(-0.00001);
        if (range.part.endsWith(".shoe")) expect(low).toBeCloseTo(0, 5);
        found.add(range.part);
      }
    }
    for (const leg of ["fore", "port.aft", "starboard.aft"])
      expect(found).toContain(leg + ".leg.shoe");
  }
}, 30000);

it("allows compact and wide compound edits without changing detail-independent owners", async () => {
  const { prepare, op, control, token } = await rig();
  for (const pin of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      arrowGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[pin]]] : [])),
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
it("projects a real pilot station, labelled lights and breakaway glazing", async () => {
  const id = "a-wing",
    model = "star-wars/" + id;
  for (const preset of arrowGallery.presets) {
    for (const lod of ["near", "mid", "far"] as const) {
      const build = await buildFlight(id, { preset: preset.name, lod, damage: true });
      expect(build.pilot?.eye[1]).toBeGreaterThan(build.pilot?.seat[1] ?? Infinity);
      expect(build.pilot?.floor).toBeLessThan(build.pilot?.seat[1] ?? -Infinity);
      expect(build.pilot?.toeStop).toBeGreaterThan(build.pilot?.seat[2] ?? Infinity);
      expect(build.exhausts).toHaveLength(6);
      expect(build.groups[0]?.anchors).toHaveLength(2);
      expect(build.engines[0]?.initial).toBe(Number(preset.values.power) / 100);
      expect(build.model.emissionControls?.map((c) => c.path)).toEqual(
        lod === "far" ? [["engines"]] : [["engines"], ["cockpit"]],
      );
      const stock = build.model.fracture?.components;
      expect(stock?.find((x) => x.part === "canopy")?.breakaway).toBe(true);
      expect(stock?.find((x) => x.part === "port.upper")?.solid).toBe(true);
      expect(stock?.find((x) => x.part === "tub")?.solid).toBeFalsy();
    }
  }
  const fleet = await buildFleet({
    pilot: { model },
    contacts: [],
    quality: "eco",
    materials: "standard",
    seed: 81,
  });
  expect(fleet.pilot?.positions.length).toBeGreaterThan(1000);
}, 45000);
it("rejects unknown controls, bad replay requests and underfunded builds", async () => {
  for (const edit of [
    { length: NaN },
    { bands: 7.5 },
    { park: 101 },
    { tips: 1 },
    { cockpit: true },
    { design: "other" },
  ])
    expect(() => decodeArrowParameters(edit)).toThrow();
  const { prepare, op, token, control } = await rig(),
    prepared = await prepare();
  expect(
    (await op.build({ prepared, level: 0, token, budget: { ...budget, triangles: 1 } }, control))
      .kind,
  ).toBe("Unknown");
  expect((await op.build({ prepared, level: 4, token, budget }, control)).kind).toBe("Unknown");
});
it("installs the correct interceptor optics while preserving flight datums and historical stock geometry", async () => {
  const { prepare, build } = await rig();
  const classic = await prepare({}),
    ship = await prepare({ detailedCockpit: true });
  expect(ship.construction.attachments).toEqual(classic.construction.attachments);
  expect(ship.construction.colliders).toEqual(classic.construction.colliders);
  const old = draws(classic, await build(classic, 0));
  expect(old.some((s) => s.part.startsWith("live."))).toBe(false);
  for (const level of [0, 1, 2]) {
    const nr = draws(ship, await build(ship, level));
    for (const id of ["radar", "target", "energy", "systems"]) {
      const parts = nr.filter((o) => o.part === "live.screen." + id);
      expect(parts.reduce((n, k) => n + k.range.indexCount, 0)).toEqual(level < 2 ? 6 : 0);
    }
    for (const id of [
      "live.lamp.threat",
      "live.lamp.boost",
      "live.lamp.damage",
      "live.lamp.brake",
      "live.lamp.fire",
      "live.lamp.power.relay",
      "live.lamp.contact.guard",
      "console.breakerCassette",
      "console.guardedBank",
      "live.stick",
      "live.throttle",
    ]) {
      expect(nr.some((x) => x.part === id)).toBe(level < 2);
    }
    expect(nr.some((x) => x.part === "instrument0.readout")).toBe(false);
    expect(nr.some((x) => x.part === "canopy")).toBe(true);
  }
}, 30000);
