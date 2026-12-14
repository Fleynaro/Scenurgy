import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { damageParts } from "../../../apps/client/games/drive/damage-parts";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { expect, it } from "vitest";
import { mountDriveVehicle } from "../../../apps/client/games/drive/mount";
import { damageHit } from "../../../apps/client/games/drive/physics-damage";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";

it("breaks one cluster in a shared draw, releases actual bumper stock and restores exact buffers", async () => {
  const card = gallery.find((c) => c.id === "modern-car");
  const values = card?.presets[0]?.values;
  if (!values) throw Error("Missing vehicle");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const anchor = new TransformNode("body", scene);
    anchor.position.set(20, 3, -7);
    const asset = await buildDriveVehicle({ ...values, lod: "near" }, "standard", 0);
    const { halfLength: z, halfWidth: x, height: y } = asset.rig;
    const car = mountDriveVehicle(scene, anchor, asset);
    const clean = scene.meshes.length;
    const expected = asset.model.meshes.map((m) => m.indices.slice());
    const stamp = (x: number, y: number, z: number, speed: number) => {
      const hit = damageHit(asset.rig, { x, y, z }, { x: 0, y: 0, z: -1 }, speed, false);
      if (!hit) throw Error("No hit");
      return hit;
    };
    function hidden(part: string) {
      let found = false;
      for (const [i, source] of asset.model.meshes.entries()) {
        for (const range of source.surfaces ?? []) {
          if ((range.sourcePart ?? range.part) !== part) continue;
          const indices = scene.meshes[i]?.getIndices();
          if (!indices) throw Error("No active draw");
          found = true;
          for (let j = range.firstIndex + 1; j < range.firstIndex + range.indexCount; j++)
            if (indices[j] !== indices[range.firstIndex]) return false;
        }
      }
      if (!found) throw Error("No part: " + part);
      return true;
    }
    const high = stamp(0.72 * x, 0.45 * y, z, 15);
    car.dent({ ...high, depth: NaN });
    car.dent({ ...high, radius: 0 });
    car.dent(stamp(0.72 * x, 0.45 * y, z, 2.5));
    expect(car.parts).toEqual({ paint: 0, lamps: 0, bumpers: 0 });
    expect(scene.meshes).toHaveLength(clean);
    car.dent(high);
    expect(car.parts.lamps).toBe(1);
    expect(hidden("front.right")).toBe(true);
    expect(hidden("front.right.running")).toBe(true);
    expect(hidden("front.left.running")).toBe(false);
    expect(hidden("front.plate")).toBe(false);
    expect(hidden("front")).toBe(false);
    expect(car.parts.paint).toBeGreaterThan(0);
    expect(scene.getMeshByName("drive.broken-lamp")?.getTotalVertices()).toBeGreaterThan(50);
    const severe = stamp(0.61 * x, 0.45 * y, z, 23);
    car.dent(severe);
    expect(car.parts.bumpers).toBe(1);
    expect(hidden("front")).toBe(true);
    expect(hidden("rear")).toBe(false);
    const dropped = scene.getMeshByName("drive.detached-bumper");
    if (!dropped) throw Error("No detached mesh");
    const ground = {
      sample: (x: number, z: number) => ({
        x,
        z,
        y: 3.12,
        nx: 0,
        ny: 1,
        nz: 0,
        kind: "road" as const,
      }),
    };
    car.frameDamage(256, 128, 0, ground);
    expect(dropped.parent).toBeNull();
    const initial = dropped.position.clone();
    for (let i = 0; i < 42; i++) car.frameDamage(256, 128, 1 / 60, ground);
    expect(dropped.position.z).toBeGreaterThan(initial.z + 0.15);
    const geometry = dropped.getVerticesData("position");
    if (!geometry) throw Error("No retained debris");
    const world = dropped.computeWorldMatrix(true);
    let bottom = Infinity;
    for (let i = 0; i < geometry.length; i += 3)
      bottom = Math.min(
        bottom,
        Vector3.TransformCoordinates(Vector3.FromArray(geometry, i), world).y,
      );
    expect(bottom).toBeCloseTo(3.123, 4);
    const settled = dropped.position.clone();
    anchor.position.x += 99;
    car.frameDamage(384, 128, 0, ground);
    expect(dropped.position.x).toBeCloseTo(settled.x - 128, 4);
    for (let i = 0; i < 8; i++) car.dent(severe);
    expect(car.parts.bumpers).toBe(1);
    expect(car.parts.paint).toBeLessThanOrEqual(2400);
    expect(scene.meshes.filter((m) => m.name === "drive.detached-bumper")).toHaveLength(1);
    car.repair();
    expect(scene.meshes).toHaveLength(clean);
    expect(car.parts).toEqual({ paint: 0, lamps: 0, bumpers: 0 });
    for (const [i, source] of asset.model.meshes.entries()) {
      const live = scene.meshes[i]?.getIndices();
      expect(live?.length).toBe(source.indices.length);
      expect(
        source.indices.every((value, j) => live?.[j] === value && expected[i]?.[j] === value),
      ).toBe(true);
    }
    car.dent(severe);
    car.dispose();
    expect(scene.meshes).toHaveLength(0);
  } finally {
    engine.dispose();
  }
}, 20000);

it("a packed plate and a rear cluster remain independent on a mid-detail van", async () => {
  const card = gallery.find((c) => c.id === "modern-car");
  const values = card?.presets.find((p) => p.name.includes("Passenger van"))?.values;
  if (!values) throw Error("Missing van");
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine),
      anchor = new TransformNode("vehicle", scene);
    const asset = await buildDriveVehicle({ ...values, lod: "mid" }, "eco", 0);
    const car = mountDriveVehicle(scene, anchor, asset);
    const rig = asset.rig;
    const hit = damageHit(
      rig,
      { x: -0.62 * rig.halfWidth, y: 0.46 * rig.height, z: -rig.halfLength },
      { x: 0, y: 0, z: 1 },
      18,
      false,
    );
    if (!hit) throw Error("No pulse");
    car.dent(hit);
    expect(car.parts.lamps).toBeGreaterThan(0);
    expect(car.parts.paint).toBeGreaterThan(0);
    car.dent(hit);
    expect(car.parts.bumpers).toBe(1);
    const mesh = scene.getMeshByName("drive.detached-bumper");
    car.frameDamage(0, 0, 0.5);
    expect(mesh?.position.z).toBeLessThan(-rig.halfLength);
    car.dispose();
    expect(scene.meshes).toHaveLength(0);
  } finally {
    engine.dispose();
  }
}, 20000);

it("never leaves a floating chip or a live shadow triangle on a shared painted apron", () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const anchor = new TransformNode("body", scene);
    const parts = damageParts(
      {
        halfWidth: 0.66,
        halfLength: 0.9,
        height: 1,
        maxSteer: 0.5,
        seats: [],
        wheels: [],
        deformation: { panels: ["apron"], maxDepth: 0.22 },
        finishDamage: {
          paint: { materials: ["red"], exposed: 0x747472, yield: 0.01 },
          assemblies: [
            {
              kind: "bumper",
              parts: [],
              outward: [0, 0, 1],
              yield: 0.47,
              skirt: { part: "apron", ceiling: 0.4 },
            },
          ],
        },
      },
      anchor,
    );
    const source: GalleryMesh = {
      part: "sheet",
      material: "red",
      color: [1, 0, 0],
      positions: Float32Array.of(
        -0.15,
        0.06,
        0.8,
        0.15,
        0.06,
        0.8,
        0,
        0.33,
        0.8,
        -0.15,
        0.56,
        0.8,
        0.15,
        0.56,
        0.8,
        0,
        0.85,
        0.8,
      ),
      indices: Uint16Array.of(0, 1, 2, 3, 4, 5),
      surfaces: [
        { part: "apron", slot: parseLocalId("pigment", "test"), firstIndex: 0, indexCount: 6 },
      ],
    };
    const mesh = new Mesh("sheet", scene);
    mesh.parent = anchor;
    mesh.setVerticesData("position", source.positions);
    mesh.setIndices(source.indices);
    parts.bind(source, mesh);
    const stamp = {
      x: 0,
      y: 0.18,
      z: 0.8,
      nx: 0,
      ny: 0,
      nz: -1,
      radius: 0.44,
      depth: 0.14,
      severity: 0.21,
      speed: 8,
    };
    // A light hit can peel the lower apron; the chip must go upon release.
    parts.dent(stamp);
    expect(parts.state.paint).toBeGreaterThan(0);
    parts.dent({ ...stamp, y: 0.68 });
    expect(parts.state.paint).toBeGreaterThan(0);
    parts.dent({ ...stamp, severity: 1 });
    expect(parts.state.bumpers).toBe(1);
    expect(Array.from(mesh.getIndices() ?? [])).toEqual([0, 0, 0, 3, 4, 5]);
    expect(scene.getMeshByName("drive.undertray")?.getTotalIndices()).toBe(3);
    const paint = scene.getMeshByName("drive.paint-loss")?.getVerticesData("position");
    if (!paint) throw Error("Missing paint");
    for (let i = 1; i < paint.length; i += 3) expect(paint[i]).toBeGreaterThan(0.54);
    const first = Array.from(paint);
    parts.repair();
    expect(Array.from(mesh.getIndices() ?? [])).toEqual([0, 1, 2, 3, 4, 5]);
    parts.dent({ ...stamp, y: 0.68 });
    expect(
      Array.from(scene.getMeshByName("drive.paint-loss")?.getVerticesData("position") ?? []),
    ).toEqual(first);
    parts.dispose();
    expect(scene.meshes).toEqual([mesh]);
  } finally {
    engine.dispose();
  }
});
