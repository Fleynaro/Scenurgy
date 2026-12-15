import { readFile } from "node:fs/promises";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { compileSeatedContact } from "@scenurgy/animations-pack/kinematics";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/russia-pack/gallery";
import { compileVehicleDrive, vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { expect, it } from "vitest";
import {
  defaultRoadModel,
  driveModels,
  supportsDrive,
} from "../../../apps/client/games/drive-catalog";
import { DriveCamera } from "../../../apps/client/games/drive/camera";
import type { DriveGround } from "../../../apps/client/games/drive/contact";
import { DrivePhysics, type DriveImpact } from "../../../apps/client/games/drive/physics";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { calibrate } from "../../../apps/client/games/drive/physics-contract";
import { accumulateDamage, damageHit } from "../../../apps/client/games/drive/physics-damage";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

const model = "russia/vaz-2105";
const vaz = resolveRoadCard(model);
const start = { x: 0, y: 0, z: 0, yaw: 0 };
const street: DriveGround = {
  sample(x, z) {
    return { x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "road" };
  },
  nearby(_x, z, r, visit) {
    if (Math.abs(z - 22) <= r + 0.2)
      visit({ id: "wall", x: 0, z: 22, yMin: 0, yMax: 3, yaw: 0, halfWidth: 8, halfLength: 0.2 });
  },
};

// Native motion splits material batches but must not replace any sheet,
// trim or custom paint when the vehicle leaves the Models viewer.
/** @param meshes - Source or partitioned material batches. @returns Total indices per finish. */
function inventory(meshes: GalleryModel["meshes"]) {
  const totals = new Map<string, number>();
  for (const mesh of meshes) {
    const key = JSON.stringify([mesh.material, mesh.color]);
    totals.set(key, (totals.get(key) ?? 0) + mesh.indices.length);
  }
  return totals;
}

it("admits only installed pack-qualified products and rejects a modern sedan recipe on the VAZ route", async () => {
  expect(driveModels).toContain(model);
  expect(supportsDrive("vehicles/vaz-2105")).toBe(false);
  expect(supportsDrive("russia/modern-car")).toBe(false);
  for (const id of driveModels) {
    const card = resolveRoadCard(id);
    expect(id.endsWith("/" + card.id)).toBe(true);
    expect(typeof card.buildGeometry).toBe("function");
  }
  const modern = resolveRoadCard(defaultRoadModel).presets[0];
  if (!modern) throw Error("Missing modern car");
  await expect(buildDriveVehicle(modern.values, "eco", 0, model)).rejects.toThrow();
  const preset = vaz.presets[0];
  if (!preset) throw Error("Missing VAZ");
  await expect(buildDriveVehicle(preset.values, "eco", 4, model)).rejects.toThrow(/passenger/i);
});

it("assembles the applied Russia card rather than a generic car with a relabelled picker", async () => {
  const browser = gallery.find((card) => card.id === "vaz-2105");
  if (!browser?.buildGeometry) throw Error("Missing VAZ in Models");
  expect(vaz.fields).toEqual(browser.fields);
  expect(vaz.presets).toEqual(browser.presets);
  const sample = vaz.presets[2];
  if (!sample) throw Error("Expected an alternative road configuration");
  const edited = Object.freeze({
    ...sample.values,
    lod: "near",
    seed: 319,
    massKg: 1210,
    acceleration: 4.9,
    diameter: 610,
  });
  const values = checkedGalleryValues(browser, edited);
  const stock = await browser.buildGeometry(
    {
      ...values,
      ...(Object.hasOwn(values, "destructible") && { destructible: false }),
      ...(Object.hasOwn(values, "cabinDetails") && { cabinDetails: true }),
    },
    { geometryQuality: "standard" },
  );
  const vehicle = await buildDriveVehicle(edited, "standard", 0, model);
  expect(vehicle.crew).toHaveLength(1);
  expect(vehicle.rig).toEqual(vehicleChassis(stock));
  expect(calibrate(vehicle.rig, {})).toMatchObject({
    massKg: edited.massKg,
    acceleration: edited.acceleration,
  });
  for (const wheel of vehicle.rig.wheels) expect(wheel.radius).toBeCloseTo(edited.diameter / 2000);

  expect(inventory(vehicle.model.meshes)).toEqual(inventory(stock.meshes));
}, 15000);

it.each([
  { model: "russia/vaz-2105" as const, closures: 6, wheelbase: 2.424 },
  { model: "russia/vaz-2105-survey" as const, closures: 6, wheelbase: 2.424 },
  { model: "russia/vaz-2108" as const, closures: 4, wheelbase: 2.46 },
  { model: "russia/vaz-2110" as const, closures: 6, wheelbase: 2.492 },
  { model: "russia/vaz-2114" as const, closures: 6, wheelbase: 2.46 },
  { model: "russia/lada-niva" as const, closures: 4, wheelbase: 2.2 },
])(
  "seats a full crew, operates the rack, damages and repairs $model",
  async ({ model, closures, wheelbase }) => {
    const sample = resolveRoadCard(model).presets[0];
    if (!sample) throw Error("Missing VAZ showroom configuration");
    const requested = { ...sample.values, lod: "near" };
    const car = structuredClone(await buildDriveVehicle(requested, "standard", 3, model));
    const { rig, crew } = car;
    expect(crew).toHaveLength(4);
    expect(new Set(crew.map(({ seat }) => seat.part)).size).toBe(4);
    const driver = crew.find(({ seat }) => seat.steering);
    if (!driver || !car.model.mechanisms) throw Error("Missing driver or running gear");
    const seated = compileSeatedContact(driver.actor.rig, driver.actor.crown, driver.seat);
    const drive = compileVehicleDrive(car.model.mechanisms);
    expect(drive.steerable).toBe(true);
    expect(drive.stations.size).toBe(4);
    expect(rig.wheels).toHaveLength(4);
    for (const wheel of rig.wheels) expect(drive.stations.get(wheel.station)).toBe(wheel.stroke);
    expect(rig.deformation?.closures).toHaveLength(closures);
    expect(calibrate(rig, {}).massKg).toBe(sample.values.massKg);
    const front = rig.wheels.find((wheel) => wheel.z > 0);
    const rear = rig.wheels.find((wheel) => wheel.z < 0);
    if (!front || !rear) throw Error("Missing road axle");
    expect(front.z - rear.z).toBeCloseTo(wheelbase, 3);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const vehicle = mountDriveVehicle(scene, new TransformNode("car", scene), car);
      vehicle.cockpit(true);
      const eye = new TargetCamera("driver", Vector3.Zero(), scene);
      const camera = new DriveCamera(eye, rig, vehicle.eye);
      camera.cycle();
      camera.frame({ ...start, pitch: 0, speed: 0 }, [0, 0], street, 1 / 60);
      // At the driver's eye the centreline is on screen right, the
      // passenger sits farther right, and the wheel is in front of us.
      const view = eye.getViewMatrix(true);
      const centre = Vector3.TransformCoordinates(new Vector3(0, 1, 1), view);
      const passenger = crew.find(
        ({ seat }) => !seat.steering && seat.support[2] === driver.seat.support[2],
      );
      if (!driver.seat.steering || !passenger) throw Error("Missing front row");
      const rim = Vector3.TransformCoordinates(Vector3.FromArray(driver.seat.steering.hub), view);
      const other = Vector3.TransformCoordinates(Vector3.FromArray(passenger.seat.support), view);
      expect(centre.x).toBeGreaterThan(0);
      expect(other.x).toBeGreaterThan(centre.x);
      expect(Math.abs(rim.x)).toBeLessThan(0.06);
      expect(rim.z).toBeLessThan(0);
      for (const steering of [-1, -0.25, 0.5, 1, 0]) {
        expect(seated.sample(steering).residual).toBeLessThan(0.022);
        vehicle.sample({
          steering,
          distanceMetres: 3 + steering,
          compressionMetres: Object.fromEntries(rig.wheels.map((w) => [w.station, w.stroke / 2])),
        });
      }
      const hit = damageHit(
        rig,
        { x: 0.67 * rig.halfWidth, y: 0.4 * rig.height, z: rig.halfLength },
        { x: 0, y: 0, z: -1 },
        23,
        false,
      );
      if (!hit) throw Error("No bodywork hit");
      const damage = accumulateDamage(rig, undefined, hit);
      expect(damage.driveLoss).toBeGreaterThan(0);
      expect(damage.steeringPull).toBeGreaterThan(0);
      vehicle.dent(hit);
      vehicle.sample({ steering: 0.5, distanceMetres: 5, damage });
      expect(vehicle.parts.paint).toBeGreaterThan(0);
      expect(vehicle.parts.lamps).toBeGreaterThan(0);
      expect(vehicle.parts.bumpers).toBe(1);
      vehicle.repair();
      expect(vehicle.parts).toEqual({ lamps: 0, paint: 0, bumpers: 0 });
      vehicle.dispose();
      expect(scene.meshes).toHaveLength(0);
    } finally {
      engine.dispose();
    }
  },
  20000,
);

it("retains the original City sedan’s own entry when its driver sits on the opposite mesh side", async () => {
  const preset = resolveRoadCard(defaultRoadModel).presets[0];
  if (!preset) throw Error("Missing City sedan");
  const city = await buildDriveVehicle(preset.values, "eco", 0, defaultRoadModel, true);
  const driver = city.crew.find(({ seat }) => seat.steering);
  if (!driver?.seat.entryDoor) throw Error("Missing City entrance");
  expect(city.boardingDoor).toBe(driver.seat.entryDoor);
  const door = city.model.mechanisms?.controls.find((c) => c.id === city.boardingDoor);
  expect(door?.outputs.some((o) => o.kind === "hinge" && o.pivot[0] < driver.seat.support[0])).toBe(
    true,
  );
}, 15000);

it.each(["russia/vaz-2105" as const, "russia/vaz-2108" as const, "russia/vaz-2110" as const, "russia/vaz-2114" as const, "russia/vaz-2105-survey" as const, "russia/lada-niva" as const])(
  "uses the builder’s driver door and drives %s into a Havok obstacle",
  async (model) => {
    const preset = resolveRoadCard(model).presets[0];
    if (!preset) throw Error("Missing VAZ");
    const car = await buildDriveVehicle(preset.values, "eco", 0, model, true);
    const driver = car.crew.find(({ seat }) => seat.steering);
    if (!driver?.seat.entryDoor) throw Error("No installed driver's door");
    expect(car.boardingDoor).toBe(driver.seat.entryDoor);
    const door = car.model.mechanisms?.controls.find((c) => c.id === car.boardingDoor);
    expect(
      door?.outputs.some((o) => o.kind === "hinge" && o.pivot[0] > driver.seat.support[0]),
    ).toBe(true);
    const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
    const events: DriveImpact[] = [];
    const physics = await DrivePhysics.create(
      car.rig,
      start,
      (e) => {
        events.push(e);
      },
      {},
      new Uint8Array(bytes).buffer,
    );
    try {
      for (let step = 0; step < 300; step++)
        physics.step(1 / 120, { throttle: 1, steering: 0.44 }, street);
      const turn = physics.sample();
      expect(Math.abs(turn.yaw)).toBeGreaterThan(0.08);
      expect(Object.values(turn.compressionMetres).every((n) => n > 0)).toBe(true);
      physics.reset(start);
      for (let step = 0; step < 800 && !events.length; step++)
        physics.step(1 / 120, { throttle: 1, steering: 0 }, street);
      expect(events[0]?.id).toBe("wall");
      expect(events[0]?.vehicle?.severity).toBeGreaterThan(0);
      expect(physics.sample().damage?.total).toBeGreaterThan(0);
      physics.reset(start);
      expect(physics.sample().damage).toBeUndefined();
      expect(physics.sample().speed).toBe(0);
    } finally {
      physics.dispose();
    }
  },
  20000,
);

it("passes the 2106, 2107 and estate geometry to the live rig and retains breakable hardware", async () => {
  if (!vaz.buildGeometry) throw Error("Missing VAZ builder");
  const classics = vaz.presets.filter((preset) => /^VAZ-210[467]/u.test(preset.name));
  expect(classics.filter((p) => p.values.headlamps === "twinRound")).toHaveLength(2);
  expect(
    classics.some((p) => p.values.gaugeLayout === "rectangular" && p.values.grilleRise === 54),
  ).toBe(true);
  expect(classics.some((p) => p.values.bodyStyle === "wagon")).toBe(true);
  for (const sample of classics) {
    const car = await buildDriveVehicle(sample.values, "eco", 1, model, true);
    const display = await vaz.buildGeometry(
      {
        ...sample.values,
        ...(Object.hasOwn(sample.values, "destructible") && { destructible: false }),
        ...(Object.hasOwn(sample.values, "cabinDetails") && { cabinDetails: true }),
      },
      { geometryQuality: "eco" },
    );
    expect(inventory(car.model.meshes), sample.name).toEqual(inventory(display.meshes));
    expect(car.crew).toHaveLength(2);
    expect(car.rig.handling).toMatchObject({
      massKg: sample.values.massKg,
      acceleration: sample.values.acceleration,
    });
    expect(car.rig.deformation?.closures).toHaveLength(6);
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const vehicle = mountDriveVehicle(scene, new TransformNode("classic", scene), car);
      const hit = damageHit(
        car.rig,
        { x: 0.66 * car.rig.halfWidth, y: 0.4 * car.rig.height, z: car.rig.halfLength },
        { x: 0, y: 0, z: -1 },
        23,
        false,
      );
      if (!hit) throw Error("No impact stock");
      vehicle.dent(hit);
      expect(vehicle.parts.lamps).toBeGreaterThan(0);
      expect(vehicle.parts.bumpers).toBe(1);
      vehicle.repair();
      expect(vehicle.parts).toEqual({ lamps: 0, paint: 0, bumpers: 0 });
      vehicle.dispose();
    } finally {
      engine.dispose();
    }
  }
}, 20000);
