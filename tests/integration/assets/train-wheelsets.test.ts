import { applyPose } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { planTrain, type TrainRequest } from "@scenurgy/vehicles-pack/trains";
import { place } from "@scenurgy/vehicles-pack/trains/track";
import { buildTrain } from "../../../asset-packs/vehicles/trains/showroom";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { expect, it } from "vitest";

it.each([0, 1, 2])(
  "rolls actual bogie stock along its track, not local reversed coach axes, LOD %d",
  async (level) => {
    const request: TrainRequest = {
      alignment: "left",
      curveRadius: 135,
      groups: [
        {
          cars: [
            { kind: "coach", overrides: { wheelDiameter: 0.94, brakes: "disc" } },
            { kind: "boxcar", reverse: true, overrides: { wheelDiameter: 0.64, brakes: "shoe" } },
          ],
        },
      ],
    };
    const cars = planTrain(request);
    const model = bindMechanisms(await buildTrain(request, level, 41));
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    const drive = compileVehicleDrive(manifest);
    const fractions = drive.sample({ distanceMetres: -0.49 });
    expect(fractions.size).toBe(2);
    const poses = compileDirectMechanismRig(manifest, model.motionParents).sample(fractions);
    expect(poses.some((p) => /\.(bearing|spring|shoe|yoke)$/.test(p.part))).toBe(false);
    expect(poses.some((p) => p.part.endsWith(".flange"))).toBe(level !== 2);
    expect(poses.some((p) => p.part.endsWith(".brake"))).toBe(level === 0);
    for (const car of cars)
      for (const [i, truck] of car.trucks.entries()) {
        expect(Math.abs(truck.yaw)).toBeGreaterThan(0.001);
        const radius = car.diameter / 2;
        const phase = (car.reverse ? 0.49 : -0.49) / radius;
        for (let j = 0; j < car.p.axles; j++) {
          const owner = car.id + ".truck" + String(i) + ".axle" + String(j) + ".left";
          const pose = poses.find((p) => p.part === owner);
          if (!pose) throw Error("Missing rolling owner " + owner);
          const x = -car.p.gauge / 2,
            z = j * car.pitch - car.wheelbase / 2;
          const initial = place(car, place(truck, [x, 2 * radius, z]));
          const expected = place(
            car,
            place(truck, [x, radius * (1 + Math.cos(phase)), z + radius * Math.sin(phase)]),
          );
          const point = applyPose(initial, { position: pose.translation, rotation: pose.rotation });
          for (const a of [0, 1, 2] as const) expect(point[a]).toBeCloseTo(expected[a], 6);
        }
      }
  },
);

it("reuses straight stock geometry but gives every carriage its own axle origins", async () => {
  const request: TrainRequest = {
    numbering: false,
    groups: [{ cars: [{ kind: "boxcar" }], repeat: 6 }],
  };
  const train = bindMechanisms(await buildTrain(request, 2, 77));
  expect(Number(train.facts?.Reused)).toBeGreaterThan(0);
  const manifest = train.mechanisms;
  validateMechanismManifest(manifest);
  const poses = compileDirectMechanismRig(manifest).sample(
    compileVehicleDrive(manifest).sample({ distanceMetres: 1 }),
  );
  const labels = poses.filter((p) => p.part.endsWith(".truck0.axle0.right"));
  expect(labels.length).toBe(6);
  expect(new Set(labels.map((p) => p.translation[1])).size).toBe(6);
});

it.each(["maglev", "monorail", "steam"] as const)("doesn't fake bogies on %s", async (kind) => {
  const model = bindMechanisms(await buildTrain({ groups: [{ cars: [{ kind }] }] }, 2, 71));
  expect(model.mechanisms?.controls.some((c) => c.id === "roll") ?? false).toBe(false);
});
