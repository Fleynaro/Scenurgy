import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { expect, it } from "vitest";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { damageHit } from "../../../apps/client/games/drive/physics-damage";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

it("unlatches only the struck leaf about its installed hinge and repairs the latch with the sheet", async () => {
  const values = gallery.find((c) => c.id === "modern-car")?.presets[0]?.values;
  if (!values) throw Error("Missing four-door car");
  const vehicle = await buildDriveVehicle(values, "standard", 0);
  const leaves = vehicle.rig.deformation?.closures;
  if (!leaves) throw Error("Missing installed leaves");
  expect(leaves).toHaveLength(6);
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine),
      car = mountDriveVehicle(scene, new TransformNode("car", scene), vehicle);
    for (const leaf of leaves) {
      const [x, y, z] = leaf.centre,
        [nx, ny, nz] = leaf.outward;
      const strike = (speed: number) => {
        const hit = damageHit(vehicle.rig, { x, y, z }, { x: -nx, y: -ny, z: -nz }, speed, false);
        if (!hit) throw Error("Missing contact");
        car.dent(hit);
      };
      const opening = () => {
        let gap = 0,
          opposite = 0,
          railSweep = 0,
          railDistortion = 0;
        for (const [i, source] of vehicle.model.meshes.entries()) {
          const live = scene.meshes[i]?.getVerticesData("position");
          if (!live) throw Error("Missing stock");
          for (const r of source.surfaces ?? []) {
            const moving = leaf.parts.includes(r.sourcePart ?? r.part);
            for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++) {
              const k = 3 * Number(source.indices[j]);
              const dx = Number(live[k]) - Number(source.positions[k]),
                dy = Number(live[k + 1]) - Number(source.positions[k + 1]),
                dz = Number(live[k + 2]) - Number(source.positions[k + 2]);
              if (moving && leaf.belt && Number(source.positions[k + 1]) >= leaf.belt[1]) {
                // Above the belt the whole pane must swing with its hinge,
                // not bend up through the padded card or out of the frame.
                railSweep = Math.max(railSweep, Math.abs(dx));
                railDistortion = Math.max(railDistortion, Math.abs(dy));
              }
              if (moving) gap = Math.max(gap, nx ? nx * dx : dy);
              if (Number(source.positions[k]) * nx + Number(source.positions[k + 2]) * nz < -0.58)
                opposite = Math.max(opposite, Math.abs(dx), Math.abs(dy), Math.abs(dz));
            }
          }
        }
        if (leaf.belt && gap > 0.08) {
          expect(railSweep).toBeGreaterThan(0.08);
          expect(railDistortion).toBeLessThan(1e-5);
        }
        expect(opposite).toBe(0);
        return gap;
      };
      strike(5);
      expect(opening()).toBeLessThan(0.018);
      car.repair();
      strike(23);
      const gap = opening();
      expect(gap).toBeGreaterThan(0.08);
      car.repair();
      expect(opening()).toBe(0);
      strike(23);
      expect(opening()).toBeCloseTo(gap, 5);
      car.repair();
    }
    car.dispose();
  } finally {
    engine.dispose();
  }
}, 20000);
