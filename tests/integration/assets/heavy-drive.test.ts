import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { compileSeatedContact } from "@scenurgy/animations-pack/kinematics";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/vehicles-pack/gallery";
import {
  centerRoadVehicle,
  vehicleChassis,
  compileVehicleDrive,
} from "@scenurgy/vehicles-pack/motion";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { damageHit } from "../../../apps/client/games/drive/physics-damage";
import { performer } from "../../../apps/client/games/performer";

function fixture<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing road fixture");
  return value;
}

function mounted(source: GalleryModel) {
  const model = centerRoadVehicle(source);
  const rig = fixture(vehicleChassis(model));
  const controls = fixture(model.mechanisms).controls.filter((c) => "drive" in c);
  const moving = bindMechanisms({ ...model, mechanisms: { schemaVersion: 1, controls } });
  return { rig, model: moving };
}

it.each([
  ["modular-truck", 34],
  ["passenger-bus", 37],
] as const)(
  "installs measured suspension, steering and crew across the rigid %s fleet",
  async (id, count) => {
    const card = fixture(gallery.find((c) => c.id === id));
    const actor = await performer(true, 1);
    let admitted = 0;
    for (const { values, name } of card.presets) {
      const cab =
        !values.trailerCount && !(Number(values.sections) > 1) && values.driverCab !== false;
      const source = await card.build({
        ...values,
        lod: "mid",
        ...(id === "passenger-bus" && { doorOpen: 0 }),
      });
      // A trailer or a concertina needs independent bodies, not extra
      // grounded stations on a single rigid brick. Far stock has no cab.
      expect(vehicleChassis(source), name).toBeUndefined();
      if (!cab) {
        expect(centerRoadVehicle(source), name).toBe(source);
        continue;
      }
      const { rig, model } = mounted(source);
      const manifest = fixture(model.mechanisms);
      const drive = compileVehicleDrive(manifest);
      expect(drive.steerable, name).toBe(true);
      expect(drive.stations.size, name).toBe(rig.wheels.length);
      expect(
        rig.wheels.some((w) => Math.abs(1 - (w.steer ?? 0)) < 1e-12),
        name,
      ).toBe(true);
      expect(
        rig.wheels.some((w) => w.steer === 0),
        name,
      ).toBe(true);
      expect(rig.handling?.massKg, name).toBeGreaterThan(1700);
      expect(
        rig.finishDamage?.assemblies.filter((a) => a.kind === "bumper"),
        name,
      ).toHaveLength(2);
      const panels = new Set(rig.deformation?.panels);
      const seat = fixture(rig.seats[0]);
      const wheel = fixture(seat.steering);
      expect(panels.has(wheel.part), name).toBe(false);
      for (const s of rig.seats) {
        expect(panels.has(s.part), name).toBe(false);
        expect(s.support[1], name).toBeGreaterThan(s.floor);
        expect(s.support[1], name).toBeLessThan(s.ceiling);
        expect(s.support[2], name).toBeLessThan(s.toeStop);
      }
      const contact = compileSeatedContact(actor.rig, actor.crown, seat);
      for (let k = -15; k <= 15; k++)
        expect(contact.sample(k / 15).residual, name).toBeLessThan(0.022);
      const sprung = fixture(rig.wheels[0]);
      const sweep = (Math.PI * sprung.radius) / 2;
      const motion = compileDirectMechanismRig(manifest, model.motionParents);
      const transforms = motion.sample(
        drive.sample({
          steering: 1,
          distanceMetres: sweep,
          compressionMetres: { [sprung.station]: sprung.stroke },
        }),
      );
      for (const w of rig.wheels) {
        expect(Math.abs(w.x), name).toBeLessThan(rig.halfWidth);
        expect(Math.abs(w.z), name).toBeLessThan(rig.halfLength);
        const tyre = w.station + ".tyre";
        expect(panels.has(tyre), name).toBe(false);
        expect(w.camber?.parts, name).toContain(tyre);
        const pose = fixture(transforms.find((p) => p.part === tyre));
        // A crown pin moves a quarter turn toward the nose. Only steerable
        // hubs yaw, only the commanded carrier rises; twins share a pivot.
        const crown = applyPose([w.x, 2 * w.radius, w.z], {
          position: pose.translation,
          rotation: pose.rotation,
        });
        const angle = rig.maxSteer * (w.steer ?? 0);
        expect(crown[0], name).toBeCloseTo(w.x + w.radius * Math.sin(angle), 5);
        expect(crown[1], name).toBeCloseTo(w.radius + (w === sprung ? w.stroke : 0), 5);
        expect(crown[2], name).toBeCloseTo(w.z + w.radius * Math.cos(angle), 5);
      }
      admitted++;
    }
    expect(admitted).toBe(count);
  },
  120000,
);

it.each(["modular-truck", "passenger-bus"])(
  "mounts both performers, breaks real %s front stock and repairs it",
  async (id) => {
    const card = fixture(gallery.find((c) => c.id === id));
    const values = fixture(card.presets[0]).values;
    const source = await card.build({
      ...values,
      lod: "near",
      ...(id === "passenger-bus" && { doorOpen: 0 }),
    });
    const { rig, model } = mounted(structuredClone(source));
    const crew = [
      { seat: fixture(rig.seats[0]), actor: await performer(true, 1) },
      { seat: fixture(rig.seats[1]), actor: await performer(false, 2) },
    ];
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const vehicle = mountDriveVehicle(scene, new TransformNode("body", scene), {
        rig,
        model,
        crew,
      });
      vehicle.cockpit(true);
      vehicle.sample({ distanceMetres: 2.1, steering: -0.8 });
      const stamp = fixture(
        damageHit(
          rig,
          { x: rig.halfWidth * 0.69, y: rig.height * 0.25, z: rig.halfLength },
          { x: 0, y: 0, z: -1 },
          23,
          false,
        ),
      );
      vehicle.dent(stamp);
      expect(vehicle.parts.lamps).toBeGreaterThan(0);
      expect(vehicle.parts.paint).toBeGreaterThan(0);
      expect(vehicle.parts.bumpers).toBe(1);
      vehicle.repair();
      expect(vehicle.parts).toEqual({ lamps: 0, paint: 0, bumpers: 0 });
      vehicle.dispose();
    } finally {
      engine.dispose();
    }
  },
  30000,
);
