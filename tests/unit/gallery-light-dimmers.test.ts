import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import {
  galleryLightRig,
  type GalleryMesh,
  type GalleryEmissionControl,
} from "@scenurgy/asset-sdk";
import { it, expect } from "vitest";
import { contextHost } from "../../apps/client/gallery/rendering/context";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";

const beam = { direction: [0, -1, 3], angle: 0.61 } as const;
const lens: GalleryMesh = {
  part: "a",
  material: "lens",
  emission: 1,
  color: [1, 1, 1],
  positions: Float32Array.of(0, 0, 1, 1, 0, 1, 0, 1, 1),
  indices: Uint16Array.of(0, 1, 2),
};
const lamp = { at: [0, 0, 1], range: 4, intensity: 8, color: 0xffdd11 } as const;
const dimmer: GalleryEmissionControl = {
  id: "output",
  label: "Output",
  kind: "emission",
  initial: 0,
  durationTicks: 60,
  parts: ["a"],
  practicals: ["left", "right"],
};
const model = {
  stage: {
    profile: "deck",
    lights: [
      { ...lamp, id: "left", beam },
      { ...lamp, id: "right", beam },
    ],
  },
  meshes: [lens],
  emissionControls: [dimmer],
} as const;

it("drives both real beams at the material fraction, retains the projection, and disposes old source classes", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const host = contextHost(scene, new DirectionalLight("key", Vector3.Down(), scene));
    const installed = bindMechanisms(model);
    host.apply(installed.stage, false);
    const points = scene.lights.filter((l) => l instanceof SpotLight);
    expect(points).toHaveLength(2);
    expect(points[0]?.direction.length()).toBeCloseTo(1);
    const player = createInteractionPlayer(
      undefined,
      [],
      () => {},
      undefined,
      [],
      undefined,
      installed,
      (c, t) => {
        for (const id of c.practicals ?? []) host.setPracticalPower(id, t);
      },
    );
    expect(points.map((l) => l.intensity)).toEqual([0, 0]);
    player.target(dimmer, 1);
    player.advance(0.5);
    expect(points.map((l) => l.intensity)).toEqual([4, 4]);
    player.target(dimmer, 0.25);
    player.advance(1);
    host.apply(installed.stage, false);
    expect(scene.lights.filter((l) => l instanceof SpotLight)).toEqual(points);
    expect(points.map((l) => l.intensity)).toEqual([2, 2]);
    host.apply({ profile: "deck", lights: [lamp] }, false);
    expect(scene.lights.filter((l) => l instanceof SpotLight)).toHaveLength(0);
    expect(scene.lights.filter((l) => l instanceof PointLight)).toHaveLength(1);
    player.dispose();
    host.resetPracticalPower();
    host.apply({ profile: "deck" }, false);
    expect(scene.lights).toHaveLength(1);
  } finally {
    engine.dispose();
  }
});

it("supports explicit dimming and keeps a different dormant switch binary", () => {
  const rig = galleryLightRig([
    { ...lamp, beam, id: "a", lens: "a", label: "A", on: false, emission: 1, continuous: true },
    { ...lamp, id: "b", lens: "b", label: "B", on: false, emission: 1 },
  ]);
  const packed = bindMechanisms({
    meshes: [lens, { ...lens, part: "b" }],
    stage: { profile: "deck", lights: rig.lights },
    lightControls: rig.lightControls,
  });
  expect(packed.stage?.lights?.[0]?.beam).toEqual(beam);
  const player = createInteractionPlayer(undefined, [], () => {}, undefined, packed.lightControls);
  const [a, b] = player.controls;
  if (!a || !b) throw Error("Missing fixture");
  expect(a.stops).toBeUndefined();
  expect(b.stops).toHaveLength(2);
  player.target(a, 0.42);
  player.advance(1);
  expect(player.read(a).current).toBeCloseTo(0.42);
  expect(() => {
    player.target(b, 0.42);
  }).toThrow();
  expect(player.read(b).current).toEqual(0);
  player.dispose();
});

it("rejects missing, shared, moved or malformed sources at worker admission", () => {
  for (const practicals of [[], ["left", "left"], ["missing"]])
    expect(() =>
      bindMechanisms({ ...model, emissionControls: [{ ...dimmer, practicals }] }),
    ).toThrow(/practical/iu);
  for (const malformed of [
    { ...beam, angle: NaN },
    { ...beam, angle: Math.PI },
    { ...beam, direction: [0, 0, 0] as const },
  ]) {
    expect(() =>
      bindMechanisms({
        ...model,
        stage: {
          ...model.stage,
          lights: [
            { ...lamp, id: "left", beam: malformed },
            { ...lamp, id: "right" },
          ],
        },
      }),
    ).toThrow(/practical/iu);
  }
  expect(() =>
    bindMechanisms({
      ...model,
      meshes: [lens, { ...lens, part: "b" }],
      emissionControls: [dimmer, { ...dimmer, id: "second", parts: ["b"] }],
    }),
  ).toThrow(/practical/iu);
  expect(() =>
    bindMechanisms({
      ...model,
      mechanisms: {
        schemaVersion: 1,
        controls: [
          {
            id: "slide",
            label: "Slide",
            initial: 0,
            durationTicks: 60,
            outputs: [{ kind: "translate", part: "a", delta: [0, 1, 0] }],
          },
        ],
      },
    }),
  ).toThrow(/practical/iu);
});
