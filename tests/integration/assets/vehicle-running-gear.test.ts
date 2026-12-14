import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { applyPose } from "@scenurgy/asset-sdk";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { layout, wishbone } from "@scenurgy/vehicles-pack/automobiles/layout";
import { defaults, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { compileVehicleDrive, vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";

function must<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing running gear fixture");
  return value;
}

const car = must(gallery.find((c) => c.id === "modern-car"));
const d = layout(parameters(defaults), true);
const equal = (a: Vec3, b: Vec3) => {
  expect(a[0]).toBeCloseTo(b[0], 5);
  expect(a[1]).toBeCloseTo(b[1], 5);
  expect(a[2]).toBeCloseTo(b[2], 5);
};

it.each(["near", "mid", "far"] as const)(
  "one game tick and real Models batches share the %s car linkage",
  async (lod) => {
    const model = bindMechanisms(await car.build({ ...defaults, seed: 31, lod }));
    const manifest = must(model.mechanisms);
    const drive = compileVehicleDrive(manifest);
    const rig = compileDirectMechanismRig(manifest, model.motionParents);
    expect(drive.steerable).toBe(true);
    expect([...drive.stations.keys()].sort()).toEqual([
      "frontLeft",
      "frontRight",
      "rearLeft",
      "rearRight",
    ]);
    const y = must(drive.stations.get("frontRight")) * 0.7;
    const input = {
      distanceMetres: (Math.PI * d.r) / 2,
      steering: 1,
      compressionMetres: { frontRight: y },
    };
    const fractions = drive.sample(input);
    expect(fractions.size).toBe(6);
    const start = rig.sample(fractions);
    const placement = (part: string, p: Vec3, poses = start) => {
      const pose = must(poses.find((m) => m.part === part));
      return applyPose(p, { position: pose.translation, rotation: pose.rotation });
    };
    const { joint, hub, mount } = wishbone(d, 1, d.front);
    const top: Vec3 = [hub[0], hub[1] + d.r, hub[2]];
    const key = mechanismAddressKey(must(manifest.controls.find((c) => c.id === "roll")));
    expect(fractions.get(key)).toBeCloseTo(0.25, 12);
    expect(drive.sample({ distanceMetres: (-Math.PI * d.r) / 2 }).get(key)).toBeCloseTo(0.75, 12);
    // Compare transformed points, not equivalent q and −q quaternions.
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = rig.sample(new Map([[key, f]]));
      equal(placement("frontRight.tyre", top, pose), [
        d.track,
        d.r * (1 + Math.cos(2 * Math.PI * f)),
        d.front + d.r * Math.sin(2 * Math.PI * f),
      ]);
    }
    const focus = placement("frontRight.tyre", hub);
    const moved = placement("frontRight.tyre", top);
    // Steering about the inboard arm joint would shift the hub fore/aft
    // at lock, despite the solver probing a fixed longitudinal station.
    const angle = must(vehicleChassis(model)).maxSteer;
    expect(focus[2]).toBeCloseTo(hub[2], 7);
    expect(Math.atan2(moved[0] - focus[0], moved[2] - focus[2])).toBeCloseTo(angle, 7);
    expect(focus[1] - hub[1]).toBeCloseTo(y, 7);
    expect(moved[1]).toBeCloseTo(focus[1], 7);
    expect(moved[0]).toBeGreaterThan(focus[0]);
    expect(moved[2]).toBeGreaterThan(focus[2]);
    equal(moved, placement("frontRight.rotor", top));
    expect(placement("frontLeft.tyre", [-hub[0], hub[1], hub[2]])[1]).toBeCloseTo(hub[1], 7);
    for (const side of [-1, 1]) {
      const rear = side < 0 ? "rearLeft.tyre" : "rearRight.tyre";
      const crown: Vec3 = [side * d.track, 2 * d.r, d.rear];
      equal(placement(rear, crown), [side * d.track, d.r, d.rear + d.r]);
    }
    // A replay must restore the same angle even after many laps, another
    // frame rate, a negative odometer, and a return to neutral.
    const reverse = rig.sample(drive.sample({ distanceMetres: -input.distanceMetres }));
    equal(placement("frontRight.tyre", top, reverse), [d.track, d.r, d.front - d.r]);
    const repeated = rig.sample(
      drive.sample({ ...input, distanceMetres: input.distanceMetres + 2e5 * Math.PI * d.r }),
    );
    equal(moved, placement("frontRight.tyre", top, repeated));
    if (lod !== "far") {
      for (const part of ["frontRight.forwardArm", "frontRight.trailingArm"]) {
        equal(mount, placement(part, mount));
        equal(placement(part, joint), placement("frontRight.spindle", joint));
      }
      expect(placement("frontRight.caliper", top)[1]).toBeCloseTo(2 * d.r + y, 7);
    }
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const draws = model.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
      const player = createInteractionPlayer(
        manifest,
        draws,
        () => {},
        undefined,
        [],
        undefined,
        model,
      );
      for (const c of manifest.controls) {
        const f = fractions.get(mechanismAddressKey(c));
        if (f !== undefined) player.target(c, f);
      }
      player.advance(2);
      // The installed shared batch (not a synthetic tyre mock) receives the
      // exact same authored model-space transform as the non-rendering host.
      const mesh = must(
        draws.find(
          ({ source }) =>
            source.part === "frontRight.tyre" ||
            source.surfaces?.some((s) => s.part === "frontRight.tyre"),
        ),
      ).mesh;
      const world = Vector3.TransformCoordinates(
        new Vector3(...top),
        mesh.computeWorldMatrix(true),
      );
      equal([world.x, world.y, world.z], moved);
      player.initial();
      player.advance(2);
      expect(mesh.computeWorldMatrix(true).isIdentity()).toBe(true);
      player.dispose();
    } finally {
      engine.dispose();
    }
  },
);

it("rejects unknown or malformed telemetry and clips over-travel at each mechanical stop", async () => {
  const manifest = must((await car.build({ ...defaults, seed: 37, lod: "far" })).mechanisms);
  const drive = compileVehicleDrive(structuredClone(manifest));
  const end = drive.sample({ distanceMetres: 0, compressionMetres: { rearRight: 2 } });
  expect([...end.values()].filter((v) => v === 1)).toHaveLength(1);
  expect(() => drive.sample({ distanceMetres: Infinity })).toThrow();
  expect(() => drive.sample({ distanceMetres: 0, steering: -1.1 })).toThrow();
  expect(() => drive.sample({ distanceMetres: 0, compressionMetres: { unknown: 1 } })).toThrow();
  expect(() =>
    drive.sample({ distanceMetres: 0, compressionMetres: { rearRight: NaN } }),
  ).toThrow();
});

it("keeps wide tyres inside the live arch throughout a loaded steering sweep", async () => {
  // Extremely inset, low-profile front stock needs both a deeper liner
  // and a larger opening. Measure the actual Far chord and transformed
  // indexed rubber rather than reproducing the layout bounds here.
  const values = {
    ...defaults,
    tyreWidth: 345,
    track: 0,
    clearance: 70,
    rimSize: 83,
    wheelSize: 0,
    width: 1.58,
  };
  const model = await car.build({ ...values, seed: 31, lod: "far" });
  const data = must(vehicleChassis(model));
  const manifest = must(model.mechanisms);
  const channels = compileVehicleDrive(manifest);
  const rig = compileDirectMechanismRig(manifest, model.motionParents);
  const wheel = must(data.wheels.find((w) => w.station === "frontRight"));
  const vertices = (part: string) => {
    const points: Vec3[] = [];
    for (const mesh of model.meshes) {
      for (const range of mesh.surfaces ?? []) {
        if (range.part !== part) continue;
        const indices = mesh.indices.subarray(
          range.firstIndex,
          range.firstIndex + range.indexCount,
        );
        for (const index of new Set(indices)) {
          const i = index * 3;
          points.push([
            Number(mesh.positions[i]),
            Number(mesh.positions[i + 1]),
            Number(mesh.positions[i + 2]),
          ]);
        }
      }
    }
    expect(points.length).toBeGreaterThan(0);
    return points;
  };
  const liner = vertices("rightFrontWell");
  const inner = Math.min(...liner.map((p) => p[0]));
  const top = liner.filter((p) => p[0] === inner).sort((a, b) => a[2] - b[2]);
  let margin = Infinity;
  for (const part of ["frontRight.tyre", "frontRight.tyre.tread"]) {
    const points = vertices(part);
    for (const steering of [-1, -0.5, 0, 0.5, 1]) {
      const sample = rig.sample(
        channels.sample({
          distanceMetres: 0.07,
          compressionMetres: { frontRight: wheel.stroke },
          steering,
        }),
      );
      const pose = must(sample.find((p) => p.part === part));
      for (const vertex of points) {
        const [x, y, z] = applyPose(vertex, {
          position: pose.translation,
          rotation: pose.rotation,
        });
        const i = top.findIndex((p) => p[2] >= z);
        const a = must(top[i - 1]),
          b = must(top[i]);
        const ceiling = a[1] + ((b[1] - a[1]) * (z - a[2])) / (b[2] - a[2]);
        margin = Math.min(margin, x - inner, ceiling - y);
      }
    }
  }
  expect(margin).toBeGreaterThan(0.001);
});
