import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { expect, it } from "vitest";
import { damageSkin } from "../../../apps/client/games/drive/damage-skin";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { damageHit, wheelToe } from "../../../apps/client/games/drive/physics-damage";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

const hit = {
  x: 0,
  y: 0,
  z: 0,
  nx: 0,
  ny: 0,
  nz: -1,
  radius: 1,
  severity: 1,
  depth: 0.21,
  speed: 19,
};

it("keeps welded draw seams together, but protects rigid ranges in the very same finish", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const skin = damageSkin({ panels: ["fold", "lip"], maxDepth: 0.31 });
    const slot = parseLocalId("paint", "test");
    // The rigid and mobile triangles deliberately coincide, not merely in
    // the same draw but in the same physical location as a second draw.
    const source: GalleryMesh = {
      part: "group",
      material: "paint",
      color: [1, 1, 1],
      positions: Float32Array.of(0, 0, 0, 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, 0, 0, 1, 0),
      normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1),
      indices: Uint16Array.of(0, 1, 2, 3, 4, 5),
      surfaces: [
        { part: "occurrence", sourcePart: "fold", firstIndex: 0, indexCount: 3, slot },
        { part: "seat", firstIndex: 3, indexCount: 3, slot },
      ],
    };
    const draws = ["fold", "lip"].map((part) => {
      const m = new Mesh(part, scene);
      m.setVerticesData("position", source.positions);
      if (!source.normals) throw Error("No normals");
      m.setVerticesData("normal", source.normals);
      skin.bind(
        part === "fold"
          ? source
          : { ...source, part, surfaces: [{ part, firstIndex: 0, indexCount: 6, slot }] },
        m,
      );
      return m;
    });
    const first = draws[0],
      second = draws[1];
    if (!first || !second) throw Error("No draws");
    skin.dent({ ...hit, x: 8 });
    skin.dent({ ...hit, radius: Number.NaN });
    expect(first.isVertexBufferUpdatable("position")).toBe(false);
    skin.dent(hit);
    const read = () => Array.from(first.getVerticesData("position") ?? []);
    const bent = read();
    expect(bent[2]).toBeLessThan(-0.2);
    expect(bent.slice(6)).toEqual(Array.from(source.positions.slice(6)));
    expect(bent.slice(0, 6)).toEqual(
      Array.from(second.getVerticesData("position")?.slice(0, 6) ?? []),
    );
    expect(source.positions[2]).toBe(0);
    const oblique = Vector3.FromArray(first.getVerticesData("normal") ?? [], 3);
    expect(oblique.length()).toBeCloseTo(1, 5);
    expect(Math.abs(oblique.x)).toBeGreaterThan(0.1);
    for (let i = 0; i < 32; i++) skin.dent(hit);
    expect(Math.hypot(...read().slice(0, 3))).toBeCloseTo(0.31, 4);
    skin.repair();
    expect(read()).toEqual(Array.from(source.positions));
    expect(first.isVertexBufferUpdatable("position")).toBe(false);
    // Turn and slide an independent panel. Convert chassis contact to that
    // draw's current frame; the dent must then follow the door back to rest.
    first.rotationQuaternion = Quaternion.RotationYawPitchRoll(Math.PI / 2, 0, 0);
    first.position.x = 2;
    skin.dent({ ...hit, x: 2, nx: -1, nz: 0 });
    expect(read()[2]).toBeCloseTo(-0.21, 2);
    expect(second.isVertexBufferUpdatable("position")).toBe(false);
    skin.dispose();
  } finally {
    engine.dispose();
  }
});

it("damages only the contacted bodywork and biases the hurt hub without shifting its sprung centre or driver", async () => {
  const values = gallery.find((c) => c.id === "modern-car")?.presets[0]?.values;
  if (!values) throw Error("Missing sedan");
  const vehicle = await buildDriveVehicle(values, "standard", 0);
  const wheel = vehicle.rig.wheels.find((w) => w.x > 0 && w.z > 0);
  const panels = vehicle.rig.deformation?.panels;
  if (!wheel?.camber || !panels) throw Error("Missing stock damage bind");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine),
      parent = new TransformNode("car", scene);
    parent.position.set(24800, 4, -7600);
    const car = mountDriveVehicle(scene, parent, vehicle);
    const pose = {
      distanceMetres: 1.12,
      steering: -0.78,
      compressionMetres: { [wheel.station]: 0.007 },
    };
    car.sample(pose);
    const target = scene.meshes.find((m) => wheel.camber?.parts.includes(m.name));
    if (!target) throw Error("Missing fitted tyre");
    const pivot = new Vector3(wheel.x, wheel.radius, wheel.z);
    const centre = () =>
      pivot
        .rotateByQuaternionToRef(target.rotationQuaternion ?? Quaternion.Identity(), new Vector3())
        .add(target.position);
    const axle = () =>
      Vector3.Right().rotateByQuaternionToRef(
        target.rotationQuaternion ?? Quaternion.Identity(),
        new Vector3(),
      );
    const before = centre(),
      straight = axle();
    const strike = damageHit(
      vehicle.rig,
      { x: vehicle.rig.halfWidth, y: wheel.radius, z: wheel.z },
      { x: -1, y: 0, z: 0 },
      22,
      false,
    );
    if (!strike) throw Error("Strike not admitted");
    const wear = { ...pose, damage: { wheels: { [wheel.station]: 1 } } };
    car.dent(strike);
    car.sample(wear);
    car.sample(wear);
    expect(Vector3.Distance(before, centre())).toBeLessThan(1e-5);
    expect(Math.atan2(-axle().z, axle().x)).toBeCloseTo(
      Math.atan2(-straight.z, straight.x) + wheelToe(wheel.x, wheel.z, 1),
      5,
    );
    expect(axle().y).toBeCloseTo(Math.sin(wheel.camber.radians), 5);
    let peak = 0,
      far = 0;
    for (const [index, source] of vehicle.model.meshes.entries()) {
      const draw = scene.meshes[index];
      const positions = draw?.getVerticesData("position");
      if (!positions) throw Error("Missing stock");
      for (let j = 0; j < positions.length; j += 3) {
        const depth = Number(source.positions[j]) - Number(positions[j]);
        peak = Math.max(peak, depth);
        if (Number(source.positions[j]) < -0.5) far = Math.max(far, Math.abs(depth));
      }
    }
    expect(peak).toBeGreaterThan(0.15);
    expect(far).toBe(0);
    expect(
      scene.meshes
        .filter((m) => m.skeleton)
        .every((m) => m instanceof Mesh && !m.isVertexBufferUpdatable("position")),
    ).toBe(true);
    car.repair();
    expect(Vector3.Distance(straight, axle())).toBeLessThan(1e-5);
    expect(scene.meshes.length).toBe(vehicle.model.meshes.length + 1);
    for (const [i, s] of vehicle.model.meshes.entries()) {
      const current = scene.meshes[i]?.getVerticesData("position");
      expect(current?.every((v, j) => v === s.positions[j])).toBe(true);
    }
    // Regression: the registration backing is a quad but its serial is
    // made up of many small painted segments. They must stay laminated.
    const front = damageHit(
      vehicle.rig,
      { x: 0.45, y: 0.68, z: vehicle.rig.halfLength },
      { x: 0, y: 0, z: -1 },
      23,
      false,
    );
    if (!front) throw Error("Missing frontal hit");
    car.dent(front);
    const offsets: number[] = [];
    for (const [i, source] of vehicle.model.meshes.entries()) {
      const live = scene.meshes[i]?.getVerticesData("position");
      if (!live) throw Error("Missing panel");
      for (const range of source.surfaces ?? []) {
        if (range.part !== "front.plate") continue;
        for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k++) {
          const j = 3 * Number(source.indices[k]) + 2;
          offsets.push(Number(source.positions[j]) - Number(live[j]));
        }
      }
    }
    expect(offsets.length).toBeGreaterThan(24);
    expect(Math.min(...offsets)).toBeGreaterThan(0.05);
    expect(Math.max(...offsets) - Math.min(...offsets)).toBeLessThan(1e-5);
    car.dispose();
    expect(scene.meshes).toHaveLength(0);
  } finally {
    engine.dispose();
  }
}, 20000);
