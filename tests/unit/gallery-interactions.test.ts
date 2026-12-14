import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { expect, it, vi } from "vitest";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { AffineDraw, createInteractionPlayer } from "../../apps/client/gallery/interactions/player";

const translate = (part: string) => ({
  part,
  kind: "translate" as const,
  delta: [0, 4, 0] as const,
});
const west: MechanismControl = {
  id: "latch",
  path: ["west"],
  label: "Hatch",
  initial: 0,
  durationTicks: 60,
  outputs: [translate("westEdge"), translate("handle")],
};
const east: MechanismControl = { ...west, path: ["east"], outputs: [translate("eastEdge")] };
const manifest: MechanismManifest = { schemaVersion: 1, controls: [west, east] };
const paint: GalleryMesh = {
  part: "wall",
  material: "oak",
  color: [1, 1, 1],
  positions: Float32Array.of(0, 0, 0, 1, 0, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0, 0, 1, 0),
  indices: Uint16Array.of(0, 1, 4, 1, 2, 3, 1, 3, 4, 0, 4, 5),
  surfaceMap: {
    width: 1,
    height: 1,
    rgba: Uint8Array.of(10, 20, 30, 255),
    uv: Float32Array.of(0, 0, 0.5, 0, 1, 0, 1, 1, 0.5, 1, 0, 1),
  },
  surfaces: ["wall", "westEdge", "eastEdge", "handle"].map((part, i) => ({
    part,
    slot: parseLocalId(part, "slot"),
    firstIndex: i * 3,
    indexCount: 3,
  })),
};
const source: GalleryModel = { mechanisms: manifest, meshes: [paint] };

it("splits a mixed paint batch once, grouping only identical strokes within a single owner", () => {
  const result = bindMechanisms(source).meshes;
  expect(result.map((m) => m.surfaces?.map((s) => s.part))).toEqual([
    ["wall"],
    ["westEdge", "handle"],
    ["eastEdge"],
  ]);
  expect(result[1]?.surfaces?.map((s) => s.firstIndex)).toEqual([0, 3]);
  expect(result.map((m) => m.indices.length)).toEqual([3, 6, 3]);
  expect(result[1]?.surfaceMap?.rgba).toBe(paint.surfaceMap?.rgba);
  expect(result[2]?.surfaceMap?.uv).toEqual(Float32Array.of(0.5, 0, 1, 1, 0.5, 1));
  expect(result[0]?.positions).not.toBe(result[1]?.positions);
  expect(source.meshes).toHaveLength(1);
  const different = {
    ...west,
    outputs: [translate("westEdge"), { ...translate("handle"), delta: [1, 4, 0] as const }],
  };
  expect(
    bindMechanisms({ ...source, mechanisms: { schemaVersion: 1, controls: [different, east] } })
      .meshes,
  ).toHaveLength(4);
});

it.each([
  ["fibres", 2],
  ["laminate", 3],
  ["section", 4],
] as const)("keeps the entire %s chart in bind-pose vertex order", (kind, stride) => {
  const flow = Float32Array.from({ length: (paint.positions.length / 3) * stride }, (_, i) => i);
  const detail = { kind, strength: 1 };
  const draws = bindMechanisms({ ...source, meshes: [{ ...paint, detail, flow }] }).meshes;
  // East uses vertices 1, 3 and 4, not a contiguous slice of the original chart.
  const expected = [1, 3, 4].flatMap((v) =>
    Array.from(flow.subarray(v * stride, (v + 1) * stride)),
  );
  expect(draws[2]?.flow).toEqual(Float32Array.from(expected));
  for (const draw of draws) expect(draw.flow?.length).toBe((draw.positions.length / 3) * stride);
});

it("keeps equal strokes with different actuator phases in separate Babylon draws", () => {
  const control: MechanismControl = {
    ...west,
    outputs: [
      { ...translate("westEdge"), phase: [0, 0.5] },
      { ...translate("handle"), phase: [0.5, 1] },
    ],
  };
  const linked: MechanismManifest = { schemaVersion: 1, controls: [control, east] };
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const draws = bindMechanisms({ ...source, mechanisms: linked }).meshes.map((source) => ({
      source,
      mesh: new Mesh(source.part, scene),
    }));
    const player = createInteractionPlayer(linked, draws, () => {});
    const position = (part: string) =>
      draws.find(({ source }) => source.part === part)?.mesh.position.y;
    player.target(control, 1);
    player.advance(0.25);
    expect(position("westEdge")).toBe(2);
    expect(position("handle")).toBe(0);
    player.advance(0.5);
    expect(position("westEdge")).toBe(4);
    expect(position("handle")).toBe(2);
    expect(position("eastEdge")).toBe(0);
    player.target(control, 0);
    player.advance(1);
    expect(position("westEdge")).toBe(0);
    expect(position("handle")).toBe(0);
  } finally {
    engine.dispose();
  }
});

it("rejects incomplete ranges, hidden owners, duplicate addresses and moving skies", () => {
  const test = (mesh: GalleryMesh, controls = manifest.controls) =>
    bindMechanisms({ meshes: [mesh], mechanisms: { schemaVersion: 1, controls } });
  expect(() => test({ ...paint, surfaces: paint.surfaces?.slice(1) ?? [] })).toThrow(/partition/u);
  expect(() => test({ ...paint, surfaces: [] })).toThrow(/Missing mechanism/u);
  expect(() => test(paint, [west, west])).toThrow(/Duplicate/u);
  expect(() => test({ ...paint, background: true })).toThrow(/foreground/u);
  const bare = { meshes: [paint] };
  expect(bindMechanisms(bare)).toBe(bare);
});

it("moves two independent children without touching stationary geometry, supports reversal and stale cleanup", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const draws = bindMechanisms(source).meshes.map((s) => ({
      source: s,
      mesh: new Mesh(s.part, scene),
    }));
    const wake = vi.fn();
    const controller = createInteractionPlayer(manifest, draws, wake);
    const notify = vi.fn();
    const detach = controller.subscribe(notify);
    expect(controller.atRest()).toBe(true);
    controller.target(west, 1);
    controller.advance(0.5);
    expect(draws.map((d) => d.mesh.position.y)).toEqual([0, 2, 0]);
    controller.target(west);
    controller.target(east, 1);
    controller.advance(1);
    expect(draws.map((d) => d.mesh.position.y)).toEqual([0, 2, 4]);
    expect(controller.atRest()).toBe(false);
    controller.target(east, 0);
    controller.advance(0.25);
    controller.target(east, 1);
    controller.advance(0.25);
    expect(controller.read(east).current).toBe(1);
    controller.initial();
    controller.advance(1);
    expect(draws.map((d) => d.mesh.position.y)).toEqual([0, 0, 0]);
    expect(controller.atRest()).toBe(true);
    detach();
    notify.mockClear();
    controller.target(east, 1);
    expect(notify).not.toHaveBeenCalled();
    controller.dispose();
    wake.mockClear();
    controller.target(west, 1);
    expect(controller.advance(0.5)).toBe(false);
    expect(wake).not.toHaveBeenCalled();
  } finally {
    engine.dispose();
  }
});

it("applies scaled and rotated model-space deltas to real Babylon matrices and restores the original pose", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const mesh = new AffineDraw("panel", scene);
    const control: MechanismControl = {
      ...west,
      outputs: [
        {
          kind: "axialScale",
          part: "panel",
          axis: [1, 0, 0],
          anchor: [2, 0, 0],
          initialScale: 1,
          finalScale: 0.25,
        },
        { kind: "hinge", part: "panel", axis: [0, 0, 1], pivot: [2, 0, 0], radians: Math.PI / 2 },
      ],
    };
    const player = createInteractionPlayer(
      { schemaVersion: 1, controls: [control] },
      [{ source: { ...paint, part: "panel", surfaces: [] }, mesh }],
      () => {},
    );
    const point = () =>
      Vector3.TransformCoordinates(new Vector3(6, 0, 0), mesh.computeWorldMatrix(true));
    player.target(control, 1);
    player.advance(1);
    expect(point().x).toBeCloseTo(2);
    expect(point().y).toBeCloseTo(1);
    expect(mesh.nonUniformScaling).toBe(true);
    player.initial();
    player.advance(1);
    expect(point().asArray()).toEqual([6, 0, 0]);
  } finally {
    engine.dispose();
  }
});

it("retains in-flight and stopped states by address only for compatible representation bindings", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const draws = bindMechanisms(source).meshes.map((s) => ({
      source: s,
      mesh: new Mesh(s.part, scene),
    }));
    const previous = createInteractionPlayer(manifest, draws, () => {});
    previous.target(west, 1);
    previous.target(east, 0.2);
    previous.advance(0.4);
    const snapshot = previous.checkpoint();
    previous.dispose();
    const switched = createInteractionPlayer(
      { ...manifest, controls: [east, west] },
      draws,
      () => {},
      snapshot,
    );
    expect(switched.read(west)).toEqual({ current: 0.4, target: 1, moving: true });
    expect(switched.read(east)).toEqual({ current: 0.2, target: 0.2, moving: false });
    switched.advance(0.1);
    expect(draws.map((d) => d.mesh.position.y)).toEqual([0, 2, 0.8]);
    const incompatible = { ...east, durationTicks: 120 };
    const replaced = createInteractionPlayer(
      { ...manifest, controls: [incompatible] },
      draws,
      () => {},
      snapshot,
    );
    expect(replaced.read(incompatible)).toEqual({ current: 0, target: 0, moving: false });
    expect(replaced.atRest()).toBe(true);
  } finally {
    engine.dispose();
  }
});

it("keeps fractional landings exact, holds between them and invalidates a changed route", () => {
  const control: MechanismControl = {
    ...east,
    stops: [
      { id: "floor0", label: "Lobby", value: 0 },
      { id: "floor1", label: "Gallery", value: 1 / 3 },
      { id: "floor2", label: "Roof", value: 1 },
    ],
  };
  const route: MechanismManifest = { schemaVersion: 1, controls: [control] };
  const lift = createInteractionPlayer(route, [], vi.fn());
  expect(() => {
    lift.target(control, 0.33);
  }).toThrow(/target/u);
  lift.target(control, 1 / 3);
  lift.advance(1);
  expect(lift.read(control).current).toBe(1 / 3);
  const replacement: MechanismControl = {
    ...control,
    stops: [
      { id: "floor0", label: "Lobby", value: 0 },
      { id: "floor1", label: "Gallery", value: 0.5 },
      { id: "floor2", label: "Roof", value: 1 },
    ],
  };
  const changed = createInteractionPlayer(
    { ...route, controls: [replacement] },
    [],
    vi.fn(),
    lift.checkpoint(),
  );
  expect(changed.read(replacement).current).toBe(0);
  lift.target(control, 1);
  lift.advance(0.25);
  lift.target(control);
  const held = lift.read(control);
  expect(held.moving).toBe(false);
  expect(held.current).toBeGreaterThan(1 / 3);
  expect(held.current).toBeLessThan(1);
  const continued = createInteractionPlayer(route, [], vi.fn(), lift.checkpoint());
  expect(continued.read(control)).toEqual(held);
  continued.initial();
  continued.advance(1);
  expect(continued.atRest()).toBe(true);
});

it("never routes a motion control with a stray light discriminator into renderer effects", () => {
  // TS structural typing can admit extra properties on a reused provider
  // object. Never let this packet bypass the checked motion timeline.
  const mislabeled = { ...west, kind: "light" };
  const ambiguous = { ...manifest, controls: [mislabeled, east] };
  expect(() => bindMechanisms({ ...source, mechanisms: ambiguous })).toThrow(/ambiguous/iu);
});
