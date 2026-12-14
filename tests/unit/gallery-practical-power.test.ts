import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createTimedGalleryControlState } from "@scenurgy/asset-runtime/mechanisms";
import { lightStops, validateGalleryLightControls } from "@scenurgy/asset-sdk";
import { contextHost } from "../../apps/client/gallery/rendering/context";
import { admittedStage } from "../../apps/client/gallery/rendering/quality";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import desk from "../../asset-packs/indoor-props/lighting/desk-lamp";
import sconce from "../../asset-packs/indoor-props/lighting/wall-sconce";
import pendant from "../../asset-packs/indoor-props/lighting/pendant-light";
import outdoors from "@scenurgy/streetscape-pack/gallery";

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
    expect(() =>
      validateGalleryLightControls(
        { ...m, lightControls: [{ ...control, light: "missing" }] },
        new Set([control.lens]),
      ),
    ).toThrow("Unbound");
  });

  it("drives only the existing named Babylon lamp from the same timeline", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const host = contextHost(scene, new DirectionalLight("key", Vector3.Down(), scene));
      const m = desk.build({ ...desk.presets[0]?.values, brightness: 0, lod: 0 });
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
      expect(builder.build({ ...deck, [parameter]: 3 }).lightControls).toBeUndefined();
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
    const over = await b.build({ ...args, central: true });
    expect(over.lightControls).toBeUndefined();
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
