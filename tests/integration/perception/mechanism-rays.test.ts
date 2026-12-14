import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import type { GeometryBatch, PreparedAsset } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { prepareMechanismOptics } from "../../../apps/client/perception/mechanism-rays";
import type { MechanismOpticalInstance } from "../../../apps/client/perception/mechanism-rays";
import { id, identity, key, sheet, stamp, symbol, wood } from "./optical-fixture";

function doors() {
  const base = sheet("leaf", 0, wood).instance;
  const first = base.built.geometry[0];
  if (!first) throw Error("Missing leaf model");
  const fixture = [
    { name: "alpha", x: 0 },
    { name: "beta", x: 5 },
    { name: "post", x: 8 },
  ] as const;
  const parts = fixture.map(({ name }) => ({
    id: key(`gate.${name}`),
    pose: identity,
    type: symbol("Plate"),
  }));
  const slots = parts.map(({ id }) => ({
    id: key(`surface.${id}`),
    part: id,
    appearance: symbol("paint"),
    substance: symbol("stock"),
    optical: wood,
  }));
  const geometry: GeometryBatch[] = fixture.map(({ name, x }, index) => ({
    ...first,
    id: key(name),
    positions: first.positions.map((n, i) => (i % 3 === 0 ? n + x : n)),
    surfaces: [{ firstIndex: 0, indexCount: 6, slot: slots[index]?.id ?? key("missing") }],
  }));
  const digest = "3".repeat(64);
  const prepared: PreparedAsset = {
    ...base.prepared,
    digest,
    construction: {
      ...base.prepared.construction,
      bounds: { min: [-1, -1, 0], max: [9, 1, 0] },
      parts,
      slots,
      colliders: [],
      lods: [
        {
          level: 0,
          deviation: 0,
          maxTriangles: 6,
          maxBytes: 5000,
          exactParts: parts.map(({ id }) => id),
          ports: [],
        },
      ],
    },
  };
  const mechanisms: MechanismManifest = {
    schemaVersion: 1,
    controls: fixture.slice(0, 2).map(({ name }) => ({
      id: "open",
      path: [name],
      label: "Open plate",
      initial: 0,
      durationTicks: 20,
      outputs: [{ part: `gate.${name}`, kind: "translate", delta: [0, 3, 0] }],
    })),
  };
  const owner = id("test:doors");
  const instance: MechanismOpticalInstance = {
    id: owner,
    // A non-origin, 90° mounted assembly exercises local-to-world conjugation.
    pose: { position: [4, 0.7, 3], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
    prepared,
    built: { ...base.built, recipe: digest, geometry },
    thinSheets: [],
    mechanisms,
  };
  return { instance, mechanisms, owner, geometry };
}
const coverage = [{ min: [-10, -10, -10], max: [10, 10, 10] }] as const;

it("occludes each exact child independently, retracts without a stale static leaf, and fences stale ticks", () => {
  const { instance, mechanisms, owner, geometry } = doors();
  const optics = prepareMechanismOptics([instance]);
  const clock = createMechanismState(mechanisms);
  const control = mechanisms.controls[0];
  if (!control) throw Error("Missing runtime gate");
  let current = stamp;
  const ray = (x: number) => ({
    expected: current,
    from: applyPose([x, 0.11, -2], instance.pose),
    to: applyPose([x, 0.11, 2], instance.pose),
  });
  const projection = () =>
    optics.capture(
      { stamp: current, instances: [{ id: owner, poses: clock.poses(current.tick) }] },
      coverage,
      () => current,
    );
  const closed = projection();
  expect(closed(ray(0.37))).toMatchObject({
    kind: "Blocked",
    surface: { instance: owner, part: "gate.alpha" },
  });
  expect(closed(ray(5.37))).toMatchObject({
    kind: "Blocked",
    surface: { instance: owner, part: "gate.beta" },
  });

  // Transfer/mutation of old worker arrays cannot change the checked source.
  geometry[0]?.positions.fill(999);
  clock.setTarget(control, 1, stamp.tick);
  current = { ...current, tick: current.tick + 20, snapshotEpoch: current.snapshotEpoch + 1 };
  const opened = projection();
  expect(opened(ray(0.37))).toEqual({ kind: "Clear", transmission: 1, crossings: 0 });
  expect(opened(ray(5.37))).toMatchObject({ kind: "Blocked", surface: { part: "gate.beta" } });
  expect(opened(ray(8.37))).toMatchObject({ kind: "Blocked", surface: { part: "gate.post" } });
  expect(closed(ray(0.37))).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
  expect(opened({ ...ray(0.37), expected: stamp })).toEqual({
    kind: "Unknown",
    reason: "StaleSnapshot",
  });
});

it("fails closed for missing, duplicated and non-rigid mechanism poses", () => {
  const { instance, mechanisms, owner } = doors();
  const optics = prepareMechanismOptics([instance]);
  const clock = createMechanismState(mechanisms);
  const [a, b] = clock.poses(stamp.tick);
  if (!a || !b) throw Error("Missing controlled plates");
  for (const poses of [[a], [a, a], [{ ...a, linear: [1, 0, 0, 0, 2, 0, 0, 0, 1] as const }, b]]) {
    const query = optics.capture(
      { stamp, instances: [{ id: owner, poses }] },
      coverage,
      () => stamp,
    );
    expect(query({ expected: stamp, from: [0, 0, -2] as Vec3, to: [0, 0, 2] as Vec3 })).toEqual({
      kind: "Unknown",
      reason: "UnsupportedOptics",
    });
  }
});
