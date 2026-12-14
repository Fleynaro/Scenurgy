import home from "@scenurgy/indoor-props-pack/home";
import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createTimedGalleryControlState } from "@scenurgy/asset-runtime/mechanisms";
import {
  type GalleryModel,
  galleryLensOwners,
  lightStops,
  validateGalleryLightControls,
} from "@scenurgy/asset-sdk";
import { contextHost } from "../../apps/client/gallery/rendering/context";
import { admittedStage } from "../../apps/client/gallery/rendering/quality";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { articles } from "@scenurgy/indoor-props-pack/technical";
import outdoors from "@scenurgy/streetscape-pack/gallery";

/** @param id - Installed technical article key. @returns Its real provider. */
function fixture(id: string) {
  const item = articles.find((article) => article.id === id);
  if (!item) throw Error("Missing fixture " + id);
  return item;
}
const desk = fixture("desk-lamp");
const sconce = fixture("wall-sconce");
const pendant = fixture("pendant-light");

describe("Gallery practical power", () => {
  it.each([0, 1, 2] as const)("binds only the real named lens and light at LOD %d", (lod) => {
    const m = desk.build({ ...desk.presets[0]?.values, lod });
    const control = m.lightControls?.[0];
    const point = admittedStage(m.stage)?.lights?.[0];
    if (!control || !point) throw Error("Missing authored pair");
    expect(point.id).toBe(control.light);
    expect(point.intensity).toBeGreaterThan(0);
    const packed = bindMechanisms(m);
    const lens = packed.meshes.find((v) => v.surfaces?.some((s) => s.part === control.lens));
    expect(lens?.surfaces?.every((range) => range.part === control.lens)).toBe(true);
    expect(lens?.part).toBe(control.lens);
    expect(m.mechanisms).toBeUndefined();
    expect(desk.buildNative({}, lod).lightControls).toBeUndefined();
    expect(() => {
      validateGalleryLightControls(
        { ...m, lightControls: [{ ...control, light: "missing" }] },
        new Set([control.lens]),
      );
    }).toThrow("Unbound");
  });

  it("drives only the existing named Babylon lamp from the same timeline", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const host = contextHost(scene, new DirectionalLight("key", Vector3.Down(), scene));
      const dark = desk.build({ ...desk.presets[0]?.values, brightness: 0, lod: 0 });
      expect(dark.stage?.lights).toEqual([]);
      const m = bindMechanisms(dark);
      expect(m.stage?.lights).toHaveLength(1);
      expect(bindMechanisms(m).stage).toEqual(m.stage);
      expect(dark.stage?.lights).toEqual([]);
      const control = m.lightControls?.[0];
      const stage = m.stage;
      const light = stage?.lights?.[0];
      if (!control || !stage || !light) throw Error("Missing lamp");
      expect(control.initial).toBe(0);
      const state = createTimedGalleryControlState({ ...control, stops: lightStops });
      // Another source with the same nominal candela must not be aliased.
      host.apply({ ...stage, lights: [light, { ...light, id: "unrelated" }] }, false);
      host.setPracticalPower(control.light, state.read(control, 0).current);
      host.light(2);
      const lamps = scene.lights.filter((l) => l instanceof PointLight);
      expect(lamps.map((l) => l.intensity)).toEqual([0, 2 * light.intensity]);
      state.setTarget(control, 1, 0);
      host.setPracticalPower(control.light, state.read(control, 9).current);
      expect(lamps.map((l) => l.intensity)).toEqual([2 * light.intensity, 2 * light.intensity]);
      expect(scene.lights.filter((l) => l instanceof PointLight)).toEqual(lamps);
      expect(state.poses(9)).toEqual([]);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

it.each([0, 1, 2] as const)(
  "bounds pendant and wall power to two independent optical heads at LOD %d",
  (lod) => {
    for (const [builder, parameter] of [
      [sconce, "branches"],
      [pendant, "arms"],
    ] as const) {
      const deck = { ...builder.presets[0]?.values, lod };
      const paired = bindMechanisms(builder.build({ ...deck, [parameter]: 2 }));
      const controls = paired.lightControls ?? [];
      expect(controls).toHaveLength(2);
      expect(new Set(controls.map((q) => q.lens)).size).toBe(2);
      expect(paired.stage?.lights?.map((q) => q.id)).toEqual(controls.map((q) => q.light));
      expect(paired.stage?.floor).toBe("none");
      expect(paired.meshes.filter((r) => controls.some((q) => q.lens === r.part))).toHaveLength(2);
      const n = parameter === "branches" ? 5 : 8;
      const unlit = builder.build({ ...deck, brightness: 0, [parameter]: n });
      expect(unlit.stage?.lights).toEqual([]);
      const grouped = bindMechanisms(unlit);
      const owners = grouped.lightControls?.flatMap(galleryLensOwners);
      expect(grouped.lightControls?.map((c) => c.initial)).toEqual([0, 0]);
      expect(grouped.stage?.lights).toHaveLength(2);
      expect(owners).toHaveLength(n);
      expect(new Set(owners).size).toBe(n);
      const draws = grouped.meshes.filter((v) => v.material === "glow");
      expect(draws).toHaveLength(2);
      for (const draw of draws) {
        const actual = draw.surfaces?.map((s) => s.part);
        const circuit = grouped.lightControls?.find((c) =>
          galleryLensOwners(c).includes(draw.part),
        );
        if (!circuit) throw Error("Lost diffuser circuit");
        expect(new Set(actual)).toEqual(new Set(galleryLensOwners(circuit)));
      }
      expect(builder.buildNative({ [parameter]: 2 }, lod).lightControls).toBeUndefined();
    }
  },
);

it("switches exactly one practical in each real two-head fixture", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const host = contextHost(scene, new DirectionalLight("key", Vector3.Down(), scene));
  try {
    for (const [builder, parameter] of [
      [sconce, "branches"],
      [pendant, "arms"],
    ] as const) {
      const model = builder.build({ ...builder.presets[0]?.values, lod: 0, [parameter]: 2 });
      const pair = model.lightControls ?? [];
      const [one, two] = pair;
      const stage = model.stage;
      if (!one || !two || !stage) throw Error("Missing independent bulbs");
      host.resetPracticalPower();
      host.apply(stage, false);
      host.light(1);
      const lamps = scene.lights.filter((l) => l instanceof PointLight);
      const original = lamps.map((l) => l.intensity);
      expect(original.every((v) => v > 0)).toBe(true);
      const a = createTimedGalleryControlState({ ...one, stops: lightStops });
      const b = createTimedGalleryControlState({ ...two, stops: lightStops });
      a.setTarget(one, 0, 0);
      host.setPracticalPower(one.light, a.read(one, one.durationTicks).current);
      expect(lamps.map((l) => l.intensity)).toEqual([0, original[1]]);
      b.setTarget(two, 0, 0);
      a.setTarget(one, 1, one.durationTicks);
      host.setPracticalPower(one.light, a.read(one, one.durationTicks * 2).current);
      host.setPracticalPower(two.light, b.read(two, two.durationTicks * 2).current);
      expect(lamps.map((l) => l.intensity)).toEqual([original[0], 0]);
      expect(scene.lights.filter((l) => l instanceof PointLight)).toEqual(lamps);
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it.each(["near", "mid", "far"] as const)(
  "uses only genuine independently addressable street lanterns at %s",
  async (lod) => {
    const b = outdoors.find((v) => v.id === "street-light");
    if (!b) throw Error("Missing installed street light");
    const args = { ...b.presets[0]?.values, lod, central: false, arms: 2, pendant: true };
    const model = bindMechanisms(await b.build(args));
    const pair = model.lightControls;
    expect(pair?.map(({ lens }) => lens)).toEqual([
      "lantern.0.diffuser.lens",
      "lantern.1.diffuser.lens",
    ]);
    const stage = admittedStage(model.stage);
    if (!stage || !pair) throw Error("Missing rated pair");
    expect(stage.floor).toBe("earth");
    expect(stage.lights?.map(({ id }) => id)).toEqual(pair.map(({ light }) => light));
    expect(stage.lights?.[0]?.at).not.toEqual(stage.lights?.[1]?.at);
    expect(model.meshes.filter(({ part }) => pair.some(({ lens }) => lens === part))).toHaveLength(
      2,
    );
    const over = bindMechanisms(await b.build({ ...args, arms: 6, central: true }));
    expect(over.stage?.lights).toHaveLength(2);
    expect(over.lightControls?.flatMap(galleryLensOwners).sort()).toEqual([
      "apex.diffuser.lens",
      ...Array.from({ length: 6 }, (_, i) => "lantern." + String(i) + ".diffuser.lens"),
    ]);
  },
);

it("keeps real practical actions bound to the stage the renderer can actually install", () => {
  const model = desk.build({ ...desk.presets[0]?.values, lod: 0 });
  const stage = model.stage;
  const control = model.lightControls?.[0];
  const light = stage?.lights?.[0];
  if (!stage || !control || !light) throw Error("Missing practical");
  // Both malformed coordinates and unrelated stage fallback used to leave
  // an active control with no corresponding Babylon light.
  for (const invalid of [
    { ...stage, lights: [{ ...light, at: [1e10, 0, 0] as const }] },
    { ...stage, lights: [{ ...light, at: new Array(3) as [number, number, number] }] },
    { ...stage, intensity: -1 },
    { ...stage, lights: [light, { ...light, id: "other", intensity: -1 }] },
  ]) {
    expect(admittedStage(invalid)).toBeUndefined();
    expect(() => bindMechanisms({ ...model, stage: invalid })).toThrow(/practical/iu);
  }
  const ambiguous = { ...control, outputs: [] };
  expect(() => bindMechanisms({ ...model, lightControls: [ambiguous] })).toThrow(/practical/iu);
});

it("refuses shared, orphan or excessive lenses and conflicting standby ratings before rendering", () => {
  const dark = sconce.build({ ...sconce.presets[0]?.values, brightness: 0, branches: 2 });
  const [a, b] = dark.lightControls ?? [];
  const standby = a?.standby;
  if (!a || !b || !standby) throw Error("Missing real fixture");
  for (const bad of [
    { ...a, linkedLenses: [a.lens] },
    { ...a, linkedLenses: [b.lens] },
    { ...a, linkedLenses: ["missing"] },
    { ...a, linkedLenses: Array.from({ length: 32 }, (_, i) => "phantom" + String(i)) },
    { ...a, standby: { ...standby, at: [0, 1e12, 0] as const } },
    { ...a, initial: 1 as const },
  ]) {
    expect(() => bindMechanisms({ ...dark, lightControls: [bad, b] })).toThrow(/practical/iu);
  }
  const stage = dark.stage;
  if (!stage) throw Error("Missing fixture stage");
  expect(() => bindMechanisms({ ...dark, stage: { ...stage, lights: [standby] } })).toThrow(
    /practical/iu,
  );
});

/** @param model - A projected, retained fixture. @param count - Actual number
 * of distinct emitting pieces. Each powered piece must belong to exactly one
 * circuit and the other circuit must remain illuminated through a complete
 * off/on cycle. Native materials and buffers are never mutated to do this. */
function checkFixture(model: GalleryModel, count: number) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const host = contextHost(scene, new DirectionalLight("key", Vector3.Down(), scene));
    const stage = model.stage,
      effects = model.lightControls;
    if (!stage || !effects?.length) throw Error("Missing practical circuit");
    const owners = effects.flatMap(galleryLensOwners);
    expect(owners).toHaveLength(count);
    expect(new Set(owners).size).toBe(count);
    const luminous = model.meshes.filter((m) => (m.emission ?? 0) > 0);
    expect(new Set(luminous.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]))).toEqual(
      new Set(owners),
    );
    for (const mesh of luminous) {
      const circuit = effects.find((c) =>
        galleryLensOwners(c).includes(mesh.surfaces?.[0]?.part ?? mesh.part),
      );
      if (!circuit) throw Error("Missing diffuser");
      expect(mesh.surfaces?.every((s) => galleryLensOwners(circuit).includes(s.part))).toBe(true);
    }
    host.apply(stage, false);
    host.light(1);
    const source = scene.lights.filter((light) => light instanceof PointLight);
    expect(stage.lights).toHaveLength(effects.length);
    expect(effects.length).toBeLessThanOrEqual(2);
    const player = createInteractionPlayer(
      undefined,
      [],
      () => {},
      undefined,
      effects,
      (c, v) => {
        host.setPracticalPower(c.light, v);
      },
    );
    const original = source.map((p) => p.intensity);
    for (const [i, c] of player.controls.entries()) {
      expect(original[i]).toBeGreaterThan(0);
      player.target(c, 0);
      player.advance(1);
      expect(source.map((p) => p.intensity)).toEqual(
        original.map((rated, j) => (i === j ? 0 : rated)),
      );
      player.target(c, 1);
      player.advance(1);
      expect(source.map((p) => p.intensity)).toEqual(original);
    }
    expect(player.atRest()).toBe(true);
    player.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

it.each([0, 1, 2] as const)(
  "uses the actual lantern, oil flame and all filament strands at LOD %d",
  (lod) => {
    for (const id of ["lantern", "oil-lamp", "light-bulb"]) {
      const item = fixture(id);
      const deck = {
        ...item.presets[0]?.values,
        lod,
        size: 1.43,
        ...(id === "light-bulb" ? { filaments: 7, tilt: 0.29 } : {}),
      };
      const model = bindMechanisms(item.build(deck));
      expect(model.lightControls).toHaveLength(1);
      expect(!!model.lightControls?.[0]?.hideWhenOff).toBe(id === "oil-lamp");
      checkFixture(model, id === "light-bulb" ? 7 : 1);
      const dark = item.build({ ...deck, brightness: 0 });
      expect(dark.stage?.lights).toEqual([]);
      expect(bindMechanisms(dark).lightControls?.[0]?.initial).toBe(0);
      expect(item.buildNative({}, lod).lightControls).toBeUndefined();
    }
  },
);

it.each(["near", "mid", "far"] as const)(
  "binds every ring or canopy strip without phantom controls at %s",
  async (lod) => {
    for (const id of ["bollard", "shelter"]) {
      const item = outdoors.find((v) => v.id === id);
      if (!item) throw Error("Missing installed " + id);
      const deck = {
        ...item.presets[0]?.values,
        lod,
        ...(id === "bollard"
          ? { posts: 8, rings: 5, rise: -0.12, luminous: true, ropes: 2 }
          : { canopyLights: 5, lean: 0.43, crown: 0.71 }),
      };
      const model = bindMechanisms(await item.build(deck));
      checkFixture(model, id === "bollard" ? 40 : 5);
      const [a, b] = model.stage?.lights ?? [];
      if (!a || !b) throw Error("Missing circuit");
      expect(a.at[1]).not.toBe(b.at[1]);
      const absent = await item.build({
        ...deck,
        ...(id === "bollard" ? { luminous: false } : { canopyLights: 0 }),
      });
      expect(absent.lightControls).toBeUndefined();
      const dormant = await item.build({ ...deck, emission: 0 });
      expect(dormant.stage?.lights).toEqual([]);
      expect(bindMechanisms(dormant).lightControls?.map((l) => l.initial)).toEqual([0, 0]);
    }
  },
);
it("operates the stationary oven practical independently of the moving door and tray", () => {
  const oven = fixture("cooker");
  const original = oven.build({ ...oven.presets[0]?.values, lod: 0 });
  expect(original.stage?.lights).toEqual([]);
  const m = bindMechanisms(original);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const host = contextHost(scene, new DirectionalLight("key", Vector3.Down(), scene));
    if (!m.stage) throw Error("Missing oven scene");
    host.apply(m.stage, false);
    const player = createInteractionPlayer(
      m.mechanisms,
      [],
      () => undefined,
      undefined,
      m.lightControls,
      (effect, value) => {
        host.setPracticalPower(effect.light, value);
      },
    );
    const door = player.controls.find((c) => c.path?.[0] === "oven"),
      tray = player.controls.find((c) => c.path?.[0] === "drawer");
    const power = player.controls.find((c) => "kind" in c);
    const bulb = scene.lights.find((l) => l instanceof PointLight);
    if (!bulb || !door || !power || !tray) throw Error("Missing joint or practical");
    const centre = bulb.position.clone();
    expect(bulb.intensity).toBe(0);
    player.target(power, 1);
    player.target(door, 1);
    player.advance(1);
    expect(bulb.intensity).toBeGreaterThan(0);
    expect(player.read(door).current).toBe(1);
    expect(player.read(tray).current).toBe(0);
    expect(bulb.position.equals(centre)).toBe(true);
    player.target(power, 0);
    player.target(tray, 1);
    player.advance(1);
    expect(bulb.intensity).toBe(0);
    expect(player.read(door).current).toBe(1);
    expect(player.read(tray).current).toBe(1);
    player.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
it.each([0, 1, 2] as const)(
  "only lights installed wick, stick and powered kettle emitters, LOD %d",
  async (detail) => {
    for (const [id, key] of [
      ["incense-holder", "stick"],
      ["candlestick", "wax"],
      ["kettle", "dock"],
    ] as const) {
      const b = home.find((v) => v.id === id);
      if (!b) throw Error("Missing " + id);
      const deck = {
        ...b.presets[0]?.values,
        detail,
        scale: 154,
        depth: 80,
        ...(id === "kettle" ? { lightRings: 3, switches: 4, dock: 26, footHeight: 15 } : {}),
      };
      const model = bindMechanisms(await b.build(deck));
      expect(model.lightControls).toHaveLength(1);
      expect(!!model.lightControls?.[0]?.hideWhenOff).toBe(id !== "kettle");
      checkFixture(model, id === "kettle" ? 4 : 1);
      const absent = await b.build({ ...deck, [key]: 0 });
      expect(absent.lightControls).toBeUndefined();
      if (id === "kettle") {
        checkFixture(bindMechanisms(await b.build({ ...deck, switches: 0 })), 3);
        expect((await b.build({ ...deck, trim: 0 })).lightControls).toBeUndefined();
        expect(
          (await b.build({ ...deck, switches: 0, lightRings: 0 })).lightControls,
        ).toBeUndefined();
      }
    }
  },
);
