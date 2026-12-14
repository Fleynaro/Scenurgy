import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { applyPose, type MotionVec } from "@scenurgy/asset-sdk";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { expect, it } from "vitest";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

it.each([
  ["Apex", 1, 2],
  ["Signal", 2, 2],
  ["Riviera", 3, 3],
  ["Hauler", 1, 3],
  ["Rake", 1, 2],
] as const)(
  "rides %s with real contacts, exact grips and installed passengers",
  async (name, riders, count) => {
    const values = gallery
      .find((c) => c.id === "motorcycle")
      ?.presets.find((p) => p.name.startsWith(name + " "))?.values;
    if (!values) throw Error("Missing motorcycle fixture");
    const original = structuredClone(values);
    const vehicle = structuredClone(
      await buildDriveVehicle({ ...values, lod: "mid" }, "standard", 2, "vehicles/motorcycle"),
    );
    expect(values).toEqual(original);
    const { rig, model, crew } = vehicle;
    expect(rig.wheels).toHaveLength(count);
    expect(!!rig.balance).toBe(count === 2);
    expect(crew).toHaveLength(riders);
    const seat = crew[0]?.seat,
      bar = seat?.straddle?.handlebar;
    const front = rig.wheels.find((w) => w.station === "front");
    if (!seat || !bar || !model.mechanisms || !front) throw Error("Missing contact");
    expect(front.x).toBeCloseTo(seat.support[0], 8);
    expect(new Set(rig.wheels.map((w) => w.x)).size).toBe(count - 1);
    expect(crew.slice(1).every((p) => !p.seat.straddle?.handlebar)).toBe(true);
    if (name === "Riviera")
      expect(crew.map((c) => c.seat.part).sort()).toEqual([
        "bike.pod.seat",
        "bike.seat",
        "bike.tail.pad",
      ]);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const chassis = new TransformNode("motorcycle", scene);
      const game = mountDriveVehicle(scene, chassis, vehicle);
      expect(scene.skeletons).toHaveLength(riders);
      expect(game.eye[1]).toBeGreaterThan(seat.support[1]);
      expect(game.eye[0]).toBeCloseTo(seat.support[0], 4);
      const driver = scene.meshes.find((m) => m.name === "bike.seat.occupant");
      if (!driver?.skeleton) throw Error("No riding pose");
      const direct = compileDirectMechanismRig(model.mechanisms, model.motionParents);
      const command = compileVehicleDrive(model.mechanisms);
      for (const steering of [0, 1, -1, 0.5, -0.5, 0]) {
        const sample = {
          distanceMetres: steering * 5,
          steering,
          compressionMetres: Object.fromEntries(
            rig.wheels.map((w) => [w.station, w.stroke * 0.68]),
          ),
        };
        game.sample(sample);
        const poses = direct.sample(command.sample(sample));
        const moved = (part: string, point: MotionVec) => {
          const pose = poses.find((v) => v.part === part);
          if (!pose) throw Error("Unbound stock: " + part);
          return Vector3.FromArray(
            applyPose(point, { position: pose.translation, rotation: pose.rotation }),
          );
        };
        for (const wheel of rig.wheels) {
          const hub: MotionVec = [wheel.x, wheel.radius, wheel.z];
          const pin = moved("bike." + wheel.station + ".hub.pin", hub);
          const tyre = moved("bike." + wheel.station + ".tyre", hub);
          expect(Vector3.Distance(pin, tyre)).toBeLessThan(1e-5);
          expect(tyre.y).toBeCloseTo(wheel.radius + wheel.stroke * 0.68, 6);
        }
        driver.computeWorldMatrix(true);
        driver.skeleton.computeAbsoluteMatrices(true);
        // Compare the actual skinned knuckle, not the desired IK target,
        // with the independent rigid pose of the rendered handlebar.
        for (const sign of [-1, 1]) {
          const bone = driver.skeleton.bones.find(
            (b) => b.name === (sign < 0 ? "right" : "left") + "Middle1",
          );
          if (!bone) throw Error("No knuckle");
          const grip = moved("bike.cockpit." + (sign < 0 ? "left" : "right") + ".grip", [
            front.x + sign * (bar.grip[0] - front.x),
            bar.grip[1],
            bar.grip[2],
          ]);
          expect(Vector3.Distance(bone.getAbsolutePosition(driver), grip)).toBeLessThan(0.003);
        }
      }
      if (name === "Apex") {
        const headlight = rig.finishDamage?.assemblies.find((g) => g.outward[2] > 0);
        if (!headlight) throw Error("Missing road lamps");
        const glass = model.meshes.find(
          (m) =>
            headlight.lenses?.includes(m.material) &&
            m.surfaces?.some((s) => headlight.parts.includes(s.sourcePart ?? s.part)),
        );
        const span = glass?.surfaces?.find((s) => headlight.parts.includes(s.sourcePart ?? s.part));
        if (!glass || !span) throw Error("Missing mounted lens");
        const at = Vector3.FromArray(glass.positions, 3 * Number(glass.indices[span.firstIndex]));
        game.dent({
          x: at.x,
          y: at.y,
          z: at.z,
          nx: 0,
          ny: 0,
          nz: -1,
          radius: 0.54,
          depth: 0.13,
          speed: 30,
          severity: 1,
        });
        expect(game.parts.lamps).toBeGreaterThan(0);
        expect(game.parts.paint).toBeGreaterThan(0);
        game.repair();
        expect(game.parts).toEqual({ paint: 0, lamps: 0, bumpers: 0 });
      }
      game.dispose();
    } finally {
      engine.dispose();
    }
  },
);
