import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { applyPose } from "@scenurgy/asset-sdk";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { compileSeatedContact, compileWheelTransfer } from "@scenurgy/animations-pack/kinematics";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { expect, it } from "vitest";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

/** @param body - Real showroom body, not a fabricated driver stub.
 * @returns Complete worker input with all registered controls. */
function car(body: string) {
  const values = gallery
    .find((c) => c.id === "modern-car")
    ?.presets.find((p) => p.values.body === body)?.values;
  if (!values) throw Error("Missing fixture");
  return values;
}

it.each(["sedan", "van", "supercar"])(
  "fits actual seated skins and follows the moving wheel in a %s",
  async (body) => {
    const vehicle = structuredClone(await buildDriveVehicle(car(body), "standard", 3));
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const parent = new TransformNode("chassis", scene);
      const game = mountDriveVehicle(scene, parent, vehicle);
      const expected = body === "supercar" ? 2 : 4;
      expect(vehicle.crew).toHaveLength(expected);
      expect(scene.meshes).toHaveLength(vehicle.model.meshes.length + expected);
      expect(scene.skeletons).toHaveLength(expected);
      expect(scene.meshes.every((m) => m.parent === parent && m.renderingGroupId === 1)).toBe(true);
      const control = vehicle.crew.find((c) => c.seat.steering);
      const column = control?.seat.steering;
      if (!control || !column) throw Error("Driver not mounted");
      const rim = scene.meshes.find((m) => m.name === column.part);
      if (!rim) throw Error("No moving steering rim");
      for (const { seat, actor } of vehicle.crew) {
        const occupant = scene.meshes.find((m) => m.name === seat.part + ".occupant");
        if (!occupant?.skeleton) throw Error("Passenger missing skin");
        const motion = compileSeatedContact(actor.rig, actor.crown, seat);
        expect(motion.size).toBeGreaterThan(0.77);
        expect(occupant.getTotalIndices() / 3).toBeLessThan(seat.steering ? 19000 : 7500);
        const matrix = occupant.computeWorldMatrix(true);
        occupant.skeleton.prepare(true);
        const skin = occupant.getPositionData(true);
        if (!skin) throw Error("No posed vertex stream");
        // Measure the real weighted skin, not the standing model's bounding box.
        let top = -Infinity,
          sole = Infinity,
          toe = -Infinity;
        for (let i = 0; i < skin.length; i += 3) {
          const p = Vector3.TransformCoordinates(Vector3.FromArray(skin, i), matrix);
          top = Math.max(top, p.y);
          sole = Math.min(sole, p.y);
          toe = Math.max(toe, p.z);
        }
        expect(top).toBeLessThanOrEqual(seat.ceiling + 1e-5);
        expect(sole).toBeGreaterThanOrEqual(seat.floor);
        expect(sole - seat.floor).toBeLessThan(0.025);
        expect(toe).toBeLessThan(seat.toeStop);
      }
      const driver = scene.meshes.find((m) => m.name === control.seat.part + ".occupant");
      if (!driver?.skeleton) throw Error("Driver missing skin");
      const actor = control.actor;
      const motion = compileSeatedContact(actor.rig, actor.crown, control.seat);
      expect(column.lock).toBeCloseTo(-14 * vehicle.rig.maxSteer);
      const view = actor.firstPerson;
      if (!view) throw Error("Missing driver eye");
      expect(game.eye[1]).toBeLessThan(control.seat.ceiling);
      expect(game.eye[1]).toBeGreaterThan(column.hub[1]);
      expect(game.eye[2]).toBeLessThan(column.hub[2]);
      expect(game.eye[0]).toBeCloseTo(control.seat.support[0], 4);
      const others = scene.meshes.filter((m) => m !== driver);
      const counts = others.map((m) => m.subMeshes[0]?.indexCount);
      const original = driver.getIndices();
      for (const active of [true, true, false, true, false]) {
        game.cockpit(active);
        expect(driver.getIndices()).toBe(original);
        expect(driver.subMeshes).toHaveLength(1);
        expect(driver.subMeshes[0]?.indexCount).toBe(
          active ? view.bodyIndices : driver.getTotalIndices(),
        );
        expect(others.map((m) => m.subMeshes[0]?.indexCount)).toEqual(counts);
      }
      expect(view.bodyIndices).toBeGreaterThan(0);
      expect(view.bodyIndices).toBeLessThan(driver.getTotalIndices());
      expect(view.bodyIndices % 3).toBe(0);
      const centre = Vector3.FromArray(column.hub);
      const axis = new Vector3(0, -column.up[2], column.up[1]);
      const before = new Map<string, Vector3>();
      const commands = Array.from({ length: 51 }, (_, n) => n / 50);
      let releases = 0;
      for (const steering of [0, 0.048, -0.048, ...commands, ...commands.map((n) => -n), 0]) {
        game.sample({
          distanceMetres: steering * 6,
          steering,
          compressionMetres: { frontLeft: 0.006 },
        });
        driver.skeleton.computeAbsoluteMatrices(true);
        expect(motion.sample(steering).residual).toBeLessThan(0.001);
        let touching = 0;
        for (const side of ["left", "right"]) {
          const finger = driver.skeleton.bones.find((b) => b.name === side + "Middle1");
          if (!finger) throw Error("Missing finger");
          const point = finger.getAbsolutePosition(driver);
          const wrist = driver.skeleton.bones
            .find((b) => b.name === side + "Hand")
            ?.getAbsolutePosition(driver);
          const elbow = driver.skeleton.bones
            .find((b) => b.name === side + "Forearm")
            ?.getAbsolutePosition(driver);
          if (!wrist || !elbow) throw Error("Missing wrist");
          // The rigid-palm solution could bend the wrist more than 100°
          // while the knuckles were still perfectly on target.
          const along = wrist.subtract(elbow).normalize();
          const palm = point.subtract(wrist).normalize();
          expect(Vector3.Dot(along, palm)).toBeGreaterThan(Math.cos((65 * Math.PI) / 180));
          const offset = point.subtract(centre);
          const gap = -Vector3.Dot(offset, axis);
          if (Math.abs(gap) < 0.001) {
            expect(Math.abs(offset.length() - column.radius)).toBeLessThan(0.019);
            touching++;
          } else {
            // Bone output, not the animation planner: the releasing hand
            // actually comes off the native wheel towards the driver.
            expect(gap).toBeGreaterThan(0);
            if (gap > 0.04) releases++;
          }
          const begin = before.get(side);
          if (!begin) before.set(side, point.clone());
          else if (Math.abs(steering) < 0.05) {
            // In the direct grip range both hands must follow the real Babylon
            // column delta, even on a reverse seek and at the final neutral pose.
            const carried = Vector3.TransformCoordinates(begin, rim.computeWorldMatrix(true));
            expect(Vector3.Distance(carried, point)).toBeLessThan(0.001);
            if (steering)
              expect(Vector3.Distance(begin, point)).toBeGreaterThan(Math.abs(steering) * 1.2);
          }
        }
        expect(touching).toBeGreaterThanOrEqual(1);
        if (steering === 0 || Math.abs(steering) === 1) expect(touching).toBe(2);
      }
      expect(releases).toBeGreaterThanOrEqual(10);
      game.dispose();
      expect(scene.meshes).toHaveLength(0);
      expect(scene.skeletons).toHaveLength(0);
      expect(parent.isDisposed()).toBe(false);
    } finally {
      engine.dispose();
    }
  },
  20000,
);

it("validates the actual saved car and caps the occupied cabin without editing the draft", async () => {
  const values = { ...car("suv"), lod: "far", cabinDetails: false, destructible: true };
  const vehicle = await buildDriveVehicle(values, "eco");
  expect(vehicle.crew).toHaveLength(2);
  expect(vehicle.model.fracture).toBeUndefined();
  expect(vehicle.rig.seats.length).toBeGreaterThanOrEqual(2);
  expect(values).toMatchObject({ lod: "far", cabinDetails: false, destructible: true });
  await expect(buildDriveVehicle({ ...values, width: 123 }, "standard")).rejects.toThrow();
  await expect(buildDriveVehicle(values, "standard", -1)).rejects.toThrow();
}, 15000);

it("reduces dormant domains without dropping geometry or a live wheel transform", async () => {
  const values = car("sedan");
  const card = gallery.find((c) => c.id === "modern-car");
  if (!card) throw Error("Missing vehicle");
  const full = bindMechanisms(await card.build(values));
  const vehicle = await buildDriveVehicle(values, "standard");
  if (!full.mechanisms) throw Error("Missing calibration");
  expect(vehicle.model.meshes.length).toBeLessThan(full.meshes.length);
  const indices = (model: typeof full) => model.meshes.reduce((n, m) => n + m.indices.length, 0);
  expect(indices(vehicle.model)).toBe(indices(full));
  const drive = compileVehicleDrive(full.mechanisms);
  const oracle = compileDirectMechanismRig(full.mechanisms, full.motionParents);
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const parent = new TransformNode("test", scene);
    const car = mountDriveVehicle(scene, parent, vehicle);
    // Reuse and overwrite the same telemetry object through movement, a
    // repeated stationary pose, then an independent rear suspension change.
    const state = {
      distanceMetres: 1.3,
      steering: -0.65,
      compressionMetres: { frontRight: 0.009, rearLeft: 0.003 },
    };
    for (const travel of [0.003, 0.003, 0.008]) {
      state.compressionMetres.rearLeft = travel;
      car.sample(state);
      const poses = oracle.sample(drive.sample(state));
      for (const wheel of vehicle.rig.wheels) {
        const name = wheel.station + ".tyre";
        const motion = poses.find((p) => p.part === name);
        const index = vehicle.model.meshes.findIndex(
          (m) => m.surfaces?.some((s) => s.part === name) || m.part === name,
        );
        const draw = scene.meshes[index];
        if (!motion || !draw) throw Error("Missing tyre");
        const p = [wheel.x, 2 * wheel.radius, wheel.z] as const;
        const expected = applyPose(p, { rotation: motion.rotation, position: motion.translation });
        const actual = Vector3.TransformCoordinates(
          Vector3.FromArray(p),
          draw.computeWorldMatrix(true),
        );
        expect(Vector3.Distance(actual, Vector3.FromArray(expected))).toBeLessThan(1e-5);
      }
    }
    car.dispose();
  } finally {
    engine.dispose();
  }
}, 15000);

it("alternates hands without phase jumps, overlap or drift under reverse seeks", () => {
  const small = compileWheelTransfer(-0.45);
  const lock = (-14 * 34 * Math.PI) / 180;
  const wheel = compileWheelTransfer(lock);
  for (const dir of [-1, 1] as const) {
    const transfers: number[] = [];
    let held = true;
    let left = wheel(1, 0),
      right = wheel(-1, 0);
    for (let i = 1; i <= 500; ++i) {
      const steering = (i / 500) * dir;
      const a = wheel(1, steering),
        b = wheel(-1, steering);
      if ((a.release || b.release) && held) transfers.push(a.release ? 1 : -1);
      held = !a.release && !b.release;
      expect(a.release * b.release).toBe(0);
      expect(Math.abs(a.angle - left.angle)).toBeLessThan(0.07);
      expect(Math.abs(b.angle - right.angle)).toBeLessThan(0.07);
      // Unbroken grips have exactly the column's signed angular velocity.
      if (!left.release && !a.release)
        expect(a.angle - left.angle).toBeCloseTo((dir * lock) / 500, 9);
      if (!right.release && !b.release)
        expect(b.angle - right.angle).toBeCloseTo((dir * lock) / 500, 9);
      left = a;
      right = b;
    }
    expect(transfers).toEqual([dir, -dir, dir, -dir, dir]);
    expect(held).toBe(true);
    expect(wheel(1, dir)).toEqual(left);
    expect(wheel(-1, dir)).toEqual(right);
    expect(small(dir, dir).release).toBe(0);
    expect(small(dir, dir).angle - small(dir, 0).angle).toBeCloseTo(-dir * 0.45);
  }
});
