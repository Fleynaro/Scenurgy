import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { mechanismAddressKey, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { layout as busLayout, place } from "@scenurgy/vehicles-pack/buses/layout";
import { parameters as bus } from "@scenurgy/vehicles-pack/buses/parameters";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import { layout as truckLayout } from "@scenurgy/vehicles-pack/trucks/layout";
import { parameters as truck } from "@scenurgy/vehicles-pack/trucks/parameters";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

function fixture<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing wheelset fixture");
  return value;
}

function roadTick(source: GalleryModel, distanceMetres: number, coupling?: number) {
  const model = bindMechanisms(source);
  const manifest = model.mechanisms;
  validateMechanismManifest(manifest);
  const rig = compileDirectMechanismRig(manifest, model.motionParents);
  const map = new Map(compileVehicleDrive(manifest).sample({ distanceMetres }));
  if (coupling !== undefined)
    map.set(
      mechanismAddressKey(fixture(manifest.controls.find((c) => c.id === "swing"))),
      coupling,
    );
  const poses = new Map(rig.sample(map).map((p) => [p.part, p]));
  const rolling = new Set(
    manifest.controls.filter((c) => c.id === "roll").flatMap((c) => c.outputs.map((o) => o.part)),
  );
  // Test the actual attachment names, not an axis inferred from a material.
  expect([...rolling].some((k) => k.endsWith("Inner.tyre"))).toBe(true);
  expect([...rolling].some((k) => /caliper|liner|wing|flap/i.test(k))).toBe(false);
  return {
    rolling,
    check(part: string, start: Vec3, end: Vec3, scale: number) {
      expect(rolling.has(part)).toBe(true);
      const pose = fixture(poses.get(part));
      const point = applyPose([start[0] * scale, start[1] * scale, start[2] * scale], {
        position: pose.translation,
        rotation: pose.rotation,
      });
      for (const i of [0, 1, 2] as const) expect(point[i]).toBeCloseTo(end[i] * scale, 6);
    },
  };
}

it.each(["near", "mid", "far"])(
  "rolls three bus sections through their own authored axes at %s",
  async (lod) => {
    const p = bus({ sections: 3, firstAngle: 31, secondAngle: -18, scale: 1.15, dual: true });
    const card = fixture(gallery.find((c) => c.id === "passenger-bus"));
    const model = await card.build({ ...p, lod, seed: 431 });
    const tick = roadTick(model, (p.scale * p.radius * Math.PI) / 2);
    for (const unit of busLayout(p))
      for (const [i, z] of unit.axles.entries()) {
        const x = unit.width / 2 - 0.025 - unit.tyreWidth / 2;
        // One quarter-turn carries the local crown towards each section's nose,
        // even when that section is yawed and translated far behind the lead.
        tick.check(
          unit.id + ".frame.axle" + String(i) + ".right.tyre",
          place(unit, [x, 2 * unit.radius, z]),
          place(unit, [x, unit.radius, z + unit.radius]),
          p.scale,
        );
      }
  },
);

it.each(["near", "mid", "far"])(
  "one truck odometer drives unequal radii and follows the live hitch at %s",
  async (lod) => {
    const p = truck({
      trailerCount: 2,
      bodyKind: "none",
      trailerKind: "semi",
      trailerAngle: 32,
      secondAngle: -17,
      radius: 0.6,
      trailerRadius: 0.4,
      scale: 1.25,
      axles: 4,
      liftAxle: true,
      drivenAxles: 1,
      dual: true,
    });
    const card = fixture(gallery.find((c) => c.id === "modular-truck"));
    const source = await card.build({ ...p, lod, seed: 79 });
    const distance = (-Math.PI * p.radius * p.scale) / 2;
    const tick = roadTick(source, distance, 0);
    expect([...tick.rolling].some((part) => part.startsWith("truck.chassis.axle2."))).toBe(false);
    const target = truckLayout({ ...p, trailerAngle: -32 });
    for (const unit of truckLayout(p))
      for (const [i, axle] of unit.axles.entries()) {
        if (axle.lift > 0) continue;
        const x = unit.width / 2 - p.trackInset / 1000 - unit.tyreWidth / 2;
        const angle = distance / (unit.radius * p.scale);
        const end = place(fixture(target[unit.index]), [
          x,
          unit.radius * (1 + Math.cos(angle)),
          axle.z + unit.radius * Math.sin(angle),
        ]);
        tick.check(
          unit.id + ".chassis.axle" + String(i + 1) + ".right.tyre",
          place(unit, [x, 2 * unit.radius, axle.z]),
          end,
          p.scale,
        );
      }
  },
);
