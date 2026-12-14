import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { EmissionBank } from "../../../apps/client/gallery/rendering/emission-bank";
import { it, expect } from "vitest";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeTvTower,
  surveyTvTower,
  linkTvTower,
  russiaManifest,
  towerPalette,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { effectiveStock } from "../../../apps/client/gallery/rendering/physical-surface";

const card = gallery.find((c) => c.id === "tv-tower");
if (!card) throw Error("Missing television tower");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);

it("publishes one family with independent dimensions, not a replica switch", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items.find((x) => x.key === "russia/tv-tower");
  expect(item?.fields.length).toBeGreaterThan(60);
  expect(item?.presets.length).toBeGreaterThanOrEqual(8);
  for (const bad of [
    { style: "white" },
    { dishes: 1.5 },
    { height: NaN },
    { sides: 1 },
    { brace: "solid" },
    { twist: 5 },
  ])
    expect(() => decodeTvTower(bad)).toThrow();
  expect(() => surveyTvTower(decodeTvTower({}), 1, 0, false, AbortSignal.abort())).toThrow();
});

it.each(card.presets)(
  "retains physical picks and drops distant cost: $name",
  async ({ values }) => {
    const vocabulary = new Set(russiaManifest.symbols.map((v) => String(v.id))),
      owners = new Map<string, string>();
    let triangles = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const cost = measure(model);

      expect(cost.triangles).toBeLessThan(triangles);
      triangles = cost.triangles;
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
      expect(model.meshes.length).toBeLessThanOrEqual(12);
      expect(model.fracture).toBeUndefined();
      for (const batch of model.meshes) {
        expect(effectiveStock(batch)).toBeTruthy();
        let offset = 0;
        for (const r of batch.surfaces ?? []) {
          if (
            r.firstIndex !== offset ||
            !r.indexCount ||
            !vocabulary.has(String(r.partType)) ||
            !vocabulary.has(String(r.substance))
          )
            throw Error("Unregistered surface " + r.slot);
          const owner = r.part + ":" + String(r.partType);
          if (lod === "near") owners.set(r.slot, owner);
          else if (owners.get(r.slot) !== owner) throw Error("Changed owner " + r.slot);
          offset += r.indexCount;
        }
        expect(offset).toBe(batch.indices.length);
      }
    }
  },
);

it("retains every ring at Far while permitting finer close work", async () => {
  if (!card.buildGeometry) throw Error("Missing geometry control");
  let triangles = 0,
    far = 0;
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const near = await card.buildGeometry(defaults, { geometryQuality });
    const distant = await card.buildGeometry({ ...defaults, lod: "far" }, { geometryQuality });
    expect(measure(near).triangles).toBeGreaterThan(triangles);
    triangles = measure(near).triangles;
    if (far) expect(measure(distant).triangles).toBe(far);
    far = measure(distant).triangles;
    expect(distant.facts?.Platforms).toBe(near.facts?.Platforms);
  }
});

it("pins just the pads, breaks real glass and keeps the open structure empty", async () => {
  const m = await card.build({
    ...defaults,
    destructible: true,
    decks: 0,
    pod: 1,
    bays: 16,
    core: 0,
    dishes: 0,
    ladder: 0,
    crown: 4,
    beacons: 0,
  });
  expect(m.fracture?.components.filter((c) => c.fixed).map((c) => c.part)).toEqual([
    "foot0",
    "foot1",
    "foot2",
    "foot3",
  ]);
  expect(m.fracture?.components.filter((c) => c.solid).map((c) => c.part)).toEqual(["lantern.f0"]);
  expect(m.fracture?.components.find((c) => c.part === "bay1.leg0")).toMatchObject({
    coreKind: "metal",
    structure: "carrier",
  });
  expect(m.fracture?.components.find((c) => c.part === "foot0")).toMatchObject({
    coreKind: "masonry",
    structure: "root",
  });
  expect(m.fracture?.components.find((c) => c.part === "lantern.f0.window0.pane")).toMatchObject({
    coreKind: "glass",
    breakaway: true,
  });
  const session = createGalleryDamageSession(m);
  const pane = session.pick([0, 136.1, 20], [0, 0, -1]);
  if (!pane) throw Error("Missing actual pane");
  expect(pane.part).toBe("lantern.f0.window0.pane");
  expect(session.impact(pane, 0.25).removed).toBeGreaterThan(0);
  expect(session.pick([0, 136.1, 20], [0, 0, -1])?.part).not.toBe(pane.part);
}, 20000);

it("seals the real provider with a level support and no false entry", async () => {
  const { namespace, version } = russiaManifest;
  const pin = { namespace, version, digest: await canonicalHash(russiaManifest) };
  await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(russiaManifest))),
  });
  const vocabulary = new Set(russiaManifest.symbols.map((v) => v.id));
  for (const pins of [{}, { sides: 10, twist: 2, clock: 0.11, stages: 6, core: 0.42, pod: 1 }]) {
    const p = decodeTvTower(pins);
    const finishes = Object.fromEntries(
      Object.entries(towerPalette(p)).map(([r, f]) => ["russia:finish." + r, f]),
    );
    for (const level of [0, 1, 2]) {
      const m = await buildGalleryProvider(
        russiaManifest,
        linkTvTower,
        p,
        level,
        432,
        finishes,
        { min: [-40, 0, -40], max: [40, 210, 40] },
        "assembly",
        (c) => {
          expect(c.parts.every((part) => vocabulary.has(part.type))).toBe(true);
          expect(
            c.slots.every((s) => vocabulary.has(s.appearance) && vocabulary.has(s.substance)),
          ).toBe(true);
          expect(c.supports[0]?.mode).toBe("requiresSupport");
          expect(c.attachments).toHaveLength(0);
          expect(c.colliders.length).toBeGreaterThan(p.sides * p.stages);
        },
      );
      expect(measure(m).triangles).toBeGreaterThan(100);
    }
  }
}, 20000);

it("moves the supported crown when its last surviving chords have been severed", async () => {
  const model = await card.build({
    ...defaults,
    destructible: true,
    height: 72,
    base: 4,
    head: 0.1,
    stages: 6,
    rise: 0,
    decks: 0,
    ladder: 0,
    feeders: 0,
    dishes: 0,
    core: 0,
    pod: 0,
  });
  const cut = createGalleryDamageSession(model);
  const head = cut.pick([0, 74, 20], [0, 0, -1]);
  const web = cut.pick([0.84, 65, 20], [0, 0, -1]);
  if (!head || !web) throw Error("Missing section");
  expect(cut.impact(web, 1, 2).detached).toBeUndefined();
  expect(cut.pick([0, 74, 20], [0, 0, -1])?.part).toBe(head.part);
  const other = cut.pick([-0.84, 65, -20], [0, 0, 1]);
  if (!other) throw Error("Expected surviving support");
  const delta = cut.impact(other, 1, 2);
  expect(delta.detached?.some((v) => v.position[1] > 70)).toBe(true);
  expect(cut.pick([0, 74, 20], [0, 0, -1])).toBeUndefined();
  const foot = cut.pick([Math.SQRT2 * 2, 0.2, 20], [0, 0, -1]);
  if (!foot) throw Error("Missing protected footing");
  expect(cut.impact(foot, 1).removed).toBe(0);
}, 20000);

it("draws an actually open, counter-wound waist rather than painted diamonds", () => {
  const p = decodeTvTower({
    height: 96,
    base: 10,
    head: 0.3,
    twist: 2,
    clock: 0,
    sides: 12,
    stages: 6,
    intermediate: 0,
  });
  const { d } = surveyTvTower(p, 2, 0);
  const forward = d.shapes.find((s) => s.id === "bay1.leg0"),
    reverse = d.shapes.find((s) => s.id === "bay1.leg0.reverse");
  if (!forward || !reverse) throw Error("Missing ruled cage");
  expect(forward.center[0]).not.toBeCloseTo(reverse.center[0]);
  expect(forward.center[1]).toBeCloseTo(reverse.center[1]);
  expect(d.shapes.filter((s) => s.type === "TowerLeg" && s.options.parent === "bay1")).toHaveLength(
    24,
  );
  expect(d.shapes.some((s) => s.type === "Pier")).toBe(false);
  expect(d.shapes.filter((s) => s.options.solid && s.type === "Foundation")).toHaveLength(p.sides);
});

it("edits only the obstruction light circuit and omits the control when unfitted", async () => {
  const model = bindMechanisms(await card.build(defaults));
  const control = model.emissionControls?.[0];
  if (!control) throw Error("Missing emitter");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine),
      bank = new EmissionBank();
    bank.install(model.emissionControls);
    const light = model.meshes.find((m) => bank.forMesh(m) === control);
    if (!light) throw Error("No wired lens");
    expect(light.surfaces?.every((r) => r.partType === "russia:ObstructionBeacon")).toBe(true);
    expect(control.parts.length).toBe(model.facts?.Beacons);
    const material = new PBRMaterial("tower", scene);
    bank.attach(control, light, material);
    const player = createInteractionPlayer(
      model.mechanisms,
      [],
      () => {},
      undefined,
      model.lightControls,
      undefined,
      model,
      (c, v) => {
        bank.set(c, v);
      },
    );
    const full = material.emissiveColor.r;
    expect(full).toBeGreaterThan(0);
    player.target(control, 0.46);
    player.advance(1);
    expect(material.emissiveColor.r).toBeCloseTo(full * 0.46);
    player.target(control, 0);
    player.advance(1);
    expect(material.emissiveColor.r).toBe(0);
    bank.clear();
  } finally {
    engine.dispose();
  }
  expect(
    (await card.build({ ...defaults, beacons: 0, tipLight: 0 })).emissionControls,
  ).toBeUndefined();
});

it("keeps Ultra rolled chords smooth, preserves the same damage prefix and never fills the cage", async () => {
  const values = card.presets[1]?.values;
  if (!values || !card.buildGeometry) throw Error("Missing counter-wound example");
  const dry = await card.buildGeometry(values, { geometryQuality: "ultra" });
  const damaged = await card.buildGeometry(
    { ...values, destructible: true },
    { geometryQuality: "ultra" },
  );
  expect(damaged.fracture?.components.some((c) => c.solid)).toBe(false);
  expect(damaged.meshes.length).toBe(dry.meshes.length);
  for (const [i, m] of damaged.meshes.entries()) {
    const source = dry.meshes[i];
    if (!source || !m.normals) throw Error("Missing dry batch");
    expect(
      Buffer.compare(Buffer.from(m.positions.buffer), Buffer.from(source.positions.buffer)),
    ).toBe(0);
    expect(Buffer.compare(Buffer.from(m.indices.buffer), Buffer.from(source.indices.buffer))).toBe(
      0,
    );
    for (let j = 0; j < m.normals.length; j += 3) {
      const l = Math.hypot(m.normals[j] ?? NaN, m.normals[j + 1] ?? NaN, m.normals[j + 2] ?? NaN);
      if (!(Math.abs(l - 1) < 0.0001)) throw Error("Non-unit turned normal");
    }
  }
  const skin = damaged.meshes.flatMap((m) => m.surfaces ?? []).find((r) => r.part === "bay0.leg0");
  expect(skin?.indexCount).toBe(3 * (14 * 4 - 4));
  const session = createGalleryDamageSession(bindMechanisms(damaged));
  // Clear vertical line through the cage; only the real deck at the crown
  // should interrupt the view. A central fill or proxy is not pickable.
  expect(session.pick([0, 0.01, 0], [0, 1, 0])?.part).toBe("crown.floor");
});

it("admits a mixed, edited recipe with an actual cast shaft at each distance", async () => {
  const values = {
    ...defaults,
    height: 97,
    core: 0.45,
    sides: 5,
    clock: 0.07,
    twist: 1,
    stages: 7,
    low: 0.61,
    high: 0.66,
    decks: 4,
    neglect: 0.15,
    pod: 1,
    skirt: 1.4,
    destructible: true,
  };
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
    expect(model.fracture?.components.filter((c) => c.fixed)).toHaveLength(6);
    expect(
      model.fracture?.components.filter((c) => c.solid && c.coreKind === "masonry"),
    ).toHaveLength(8);
    expect(
      model.fracture?.components.filter((c) => c.solid && c.coreKind === "metal"),
    ).toHaveLength(1);
    const session = createGalleryDamageSession(model);
    expect(session.pick([0, 3, 0], [1, 0, 0])?.part).toBe("bay0.pier");
  }
});

it("terminates access runs on each face of the service plate, with a separate fixed hatch", () => {
  const { seed, lod, destructible, ...pins } = checkedGalleryValues(card, card.presets[2]?.values);
  expect(lod).toBe("near");
  expect(destructible).toBe(false);
  const p = decodeTvTower(pins);
  const d = surveyTvTower(p, Number(seed), 0, true, undefined, "ultra").d;
  const steps = d.shapes.filter((s) => s.type === "LadderRung");
  const covers = d.shapes.filter((s) => s.type === "AccessCover");
  expect(covers).toHaveLength(p.decks);
  expect(steps.length).toBeGreaterThan(100);
  for (const cover of covers) {
    const deck = cover.options.parent ?? "";
    const height = d.groups.get(deck)?.position[1];
    if (height === undefined) throw Error("Missing platform");
    expect(cover.center[1] - cover.size[1] / 2).toBeCloseTo(height + p.slab, 5);
    expect(
      steps.every(
        (q) =>
          q.center[1] + q.size[1] / 2 < height || q.center[1] - q.size[1] / 2 > height + p.slab,
      ),
    ).toBe(true);
    expect(
      d.shapes.filter((s) => s.options.parent === cover.id && s.type === "HatchRim"),
    ).toHaveLength(4);
  }
  const plain = surveyTvTower({ ...p, ladder: 0 }, Number(seed), 0, true, undefined, "ultra").d;
  expect(plain.shapes.some((s) => s.type === "AccessCover")).toBe(false);
});
