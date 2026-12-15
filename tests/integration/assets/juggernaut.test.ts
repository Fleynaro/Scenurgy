import { readFile } from "node:fs/promises";
import { it, expect } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Scene } from "@babylonjs/core/scene";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { compileVehicleDrive, vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { buildJuggernaut, juggernautGallery } from "@scenurgy/star-wars-pack/vehicles/juggernaut";
import { calibrate } from "../../../apps/client/games/drive/physics-contract";
import { pickSpawn } from "../../../apps/client/games/drive/spawn";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { DrivePhysics } from "../../../apps/client/games/drive/physics";
import type { DriveGround } from "../../../apps/client/games/drive/contact";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { DriveCamera } from "../../../apps/client/games/drive/camera";
import { DeckPassage } from "../../../apps/client/games/drive/passage";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";
import { resolveRoadCard } from "../../../apps/client/games/drive/providers";

function requireValue<T>(v: T | undefined): T {
  if (v === undefined) throw Error("Missing fixture");
  return v;
}
const id = "star-wars/juggernaut";
const leaf = "a6.port.leaf";
function bind(model: GalleryModel) {
  const manifest = requireValue(model.mechanisms);
  const rig = requireValue(vehicleChassis(model));
  const motion = compileDirectMechanismRig(manifest, model.motionParents);
  const control = requireValue(
    manifest.controls.find((c) => c.id === requireValue(rig.passage).door),
  );
  const opening = requireValue(
    motion.sample(new Map([[mechanismAddressKey(control), 1]])).find((x) => x.part === leaf),
  );
  return { motion, rig, manifest, opening };
}

/** Independent double-sided Möller–Trumbore probes against the actual
 * local triangles, never the generous vehicle/terrain proxy. */
function hit(model: GalleryModel, open: boolean, sight = false) {
  const { rig, opening } = bind(model);
  const eyes = requireValue(rig.passage).eyes.map((e) => Vector3.FromArray(e));
  const rays = sight
    ? [-1.03, 1.03].flatMap((x) =>
        [-0.09, 0, 0.09].map(
          (dx) => new Ray(new Vector3(x + dx, 14.03, 21.7), new Vector3(0, 0, 1), 3.3),
        ),
      )
    : eyes.slice(1).flatMap((end, i) => {
        const start = requireValue(eyes[i]),
          d = end.subtract(start);
        // Sample head, ankle and shoulder clearance as well as the centreline.
        const dir = d.normalizeToNew();
        const side = new Vector3(-dir.z, 0, dir.x).scale(0.235);
        return [
          start,
          start.add(new Vector3(0, 0.23, 0)),
          start.add(new Vector3(0, -1.4, 0)),
          start.add(side),
          start.subtract(side),
        ].map((point) => new Ray(point, dir, d.length()));
      });
  const blocked = new Set<string>();
  for (const m of model.meshes) {
    const v = m.positions;
    for (const group of requireValue(m.surfaces)) {
      const vertex = (at: number) => {
        const index = requireValue(m.indices[at]) * 3;
        if (!open || group.part !== leaf) return Vector3.FromArray(v, index);
        const xyz = applyPose(
          [requireValue(v[index]), requireValue(v[index + 1]), requireValue(v[index + 2])],
          { position: opening.translation, rotation: opening.rotation },
        );
        return Vector3.FromArray(xyz);
      };
      for (let i = group.firstIndex; i < group.firstIndex + group.indexCount; i += 3) {
        const a = vertex(i),
          b = vertex(i + 1),
          c = vertex(i + 2);
        for (const ray of rays) {
          const contact = ray.intersectsTriangle(a, b, c);
          if (contact && contact.distance >= 0 && contact.distance <= ray.length)
            blocked.add(sight && m.stock === "glass" ? "windshield" : group.part);
        }
      }
    }
  }
  return [...blocked];
}

it("retains five pairs, mirrored travel and a real cut through both bulkheads on all LODs", async () => {
  let previous = Infinity;
  for (const level of [0, 1, 2] as const) {
    const model = await buildJuggernaut(level);
    const { motion, rig, manifest } = bind(model);
    expect(hit(model, false)).toEqual([leaf]);
    expect(hit(model, true)).toEqual([]);
    expect(hit(model, false, true)).toEqual(["windshield"]);
    const drive = compileVehicleDrive(manifest);
    expect(drive.stations.size).toBe(10);
    const loaded = requireValue(rig.wheels[3]);
    const transforms = motion.sample(
      drive.sample({
        distanceMetres: (loaded.radius * Math.PI) / 2,
        steering: 1,
        compressionMetres: { [loaded.station]: loaded.stroke },
      }),
    );
    for (const w of rig.wheels) {
      const pose = requireValue(transforms.find((t) => t.part === w.station + ".wheel"));
      const pin = applyPose([w.x, 2 * w.radius, w.z], {
        position: pose.translation,
        rotation: pose.rotation,
      });
      expect(pin[0]).toBeCloseTo(
        w.x + w.radius * Math.sin(requireValue(w.steer) * rig.maxSteer),
        5,
      );
      expect(pin[1]).toBeCloseTo(w.radius + (w === loaded ? w.stroke : 0), 5);
      expect(pin[2]).toBeCloseTo(
        w.z + w.radius * Math.cos(requireValue(w.steer) * rig.maxSteer),
        5,
      );
    }
    let count = 0;
    for (const m of model.meshes) {
      expect(
        m.positions.every(Number.isFinite) && requireValue(m.normals).every(Number.isFinite),
      ).toBe(true);
      expect(requireValue(m.surfaces).reduce((n, r) => n + r.indexCount, 0)).toBe(m.indices.length);
      expect(m.indices.every((i) => i < m.positions.length / 3)).toBe(true);
      count += m.indices.length / 3;
    }
    expect(count).toBeLessThan(previous);
    previous = count;
  }
});

it("bounds the giant opt-in and rejects the same oversized stock on ordinary cars", async () => {
  const card = resolveRoadCard(id);
  expect(card).toBe(juggernautGallery);
  for (const { values } of card.presets) {
    const rig = requireValue(vehicleChassis(await card.build({ ...values, lod: "mid" })));
    expect(calibrate(rig, {}).massKg).toBe(82000);
    const { profile, ...ordinary } = rig;
    expect(profile).toBe("oversized");
    for (const invalid of [
      ordinary,
      { ...rig, halfWidth: 14.01 },
      { ...rig, height: 32.01 },
      { ...rig, wheels: rig.wheels.slice(2) },
      { ...rig, wheels: rig.wheels.map((w, i) => (i ? w : { ...w, radius: 3.95 })) },
      { ...rig, wheels: rig.wheels.map((w) => ({ ...w, radius: 4.26 })) },
    ])
      expect(() => calibrate(invalid, {})).toThrow();
  }
});

it("installs three performers, blocks departure during folding and resets", async () => {
  const vehicle = await buildDriveVehicle(
    requireValue(juggernautGallery.presets[0]).values,
    "standard",
    2,
    id,
  );
  expect(vehicle.crew).toHaveLength(3);
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const car = mountDriveVehicle(scene, new TransformNode("body", scene), vehicle);
    const passage = new DeckPassage(requireValue(vehicle.rig.passage));
    const camera = new TargetCamera("Visitor", Vector3.Zero(), scene);
    const view = new DriveCamera(camera, vehicle.rig, car.eye);
    const ground: DriveGround = {
      sample: () => undefined,
      nearby() {
        return;
      },
    };
    const visit = () => {
      view.frame({ x: 53, z: -7, y: 15, yaw: 0, pitch: 0, speed: 0 }, [50, -10], ground, 1 / 60);
      camera.getViewMatrix(true);
      expect(camera.position.x).toBeCloseTo(3 + passage.eye[0]);
      expect(camera.position.y).toBeCloseTo(15 + passage.eye[1]);
      expect(camera.position.z).toBeCloseTo(3 + passage.eye[2]);
      return camera.getTarget().subtract(camera.position).normalize();
    };
    expect(passage.interact(3)).toBe(false);
    expect(passage.interact(0)).toBe(true);
    passage.step(0.55, 1);
    expect(passage.fraction).toBeGreaterThan(0);
    expect(passage.distance).toBe(0);
    passage.step(0.8, 1);
    car.setDoor(passage.fraction);
    car.sample({ distanceMetres: 2.3, steering: -0.76 });
    view.walkDeck(passage);
    expect(visit().x).toBeLessThan(-0.98);
    passage.step(12, 1);
    expect(passage.eye[2]).toBeCloseTo(19.93);
    expect(visit().z).toBeGreaterThan(0.98);
    passage.step(12, -1);
    expect(passage.distance).toBe(0);
    expect(passage.interact(0)).toBe(true);
    passage.step(2, 0);
    car.setDoor(passage.fraction);
    expect(passage.active).toBe(false);
    view.walkDeck(undefined);
    expect(view.name).toBe("Chase");
    car.dispose();
  } finally {
    engine.dispose();
  }
});

it("moves and turns all ten Havok contacts and returns to rest after reset", async () => {
  const ground: DriveGround = {
    sample: (x, z) => ({ x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "road" }),
    nearby() {
      return;
    },
  };
  const rig = requireValue(vehicleChassis(await buildJuggernaut(1)));
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const start = { x: 0, y: 0, z: 0, yaw: 0 };
  const physics = await DrivePhysics.create(
    rig,
    start,
    undefined,
    {},
    new Uint8Array(bytes).buffer,
  );
  try {
    for (let i = 0; i < 840; i++)
      if (!physics.step(1 / 120, { throttle: 1, steering: i < 360 ? 0 : 0.85 }, ground))
        throw Error("Blocked");
    const pose = physics.sample();
    expect(pose.speed).toBeGreaterThan(3);
    expect(pose.z).toBeGreaterThan(10);
    expect(Math.abs(pose.yaw)).toBeGreaterThan(0.06);
    expect(Object.values(pose.compressionMetres).filter((v) => v > 0)).toHaveLength(10);
    physics.reset(start);
    expect(physics.sample().speed).toBe(0);
  } finally {
    physics.dispose();
  }
});

it("prefers a clear departure for the long body without moving normal field spawns", () => {
  const grid = new SurfaceGrid({ min: { x: -96, z: -96 }, max: { x: 96, z: 96 } });
  const ground: DriveGround = {
    sample: (x, z) => ({ x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "terrain" }),
    nearby(_x, _z, _radius, visit) {
      visit({ id: "tree", x: 0, z: 29, yMin: 0, yMax: 7, halfWidth: 0.5, halfLength: 0.5, yaw: 0 });
    },
  };
  expect(pickSpawn(ground, grid, 12.8, 24.7, undefined, 30.2)).toEqual({
    x: 0,
    y: 0,
    z: 0,
    yaw: Math.PI / 2,
  });
  expect(pickSpawn(ground, grid, 8, 24.7, undefined, 25)).toEqual({ x: 0, y: 0, z: 0, yaw: 0 });
});
