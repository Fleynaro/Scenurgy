import { readFile } from "node:fs/promises";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { compileVehicleDrive, vehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { DrivePhysics } from "../../../apps/client/games/drive/physics";
import { describe, expect, it } from "vitest";
import {
  openVectorGeneration,
  type Instance,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { ResidentGround, type GroundFrame } from "../../../apps/client/games/drive/ground";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
import { examples } from "../../../apps/client/generation/examples";
import { windowBounds } from "../../../apps/client/generation/window";

const center = { x: 0, z: 0 };
const ordinary = (instances: readonly Instance[]): GroundFrame => ({
  center,
  radius: 0,
  instances,
});
function sheet(id: string, classId = "terrain", y = 0, material = "soil", rise = 0): Instance {
  return {
    id,
    classId,
    providerId: "test",
    at: { x: 0, z: 0, y },
    yaw: 0,
    meshes: [
      {
        color: [1, 1, 1],
        material,
        part: classId,
        positions: new Float32Array([0, 0, 0, 0, rise, 128, 128, rise, 128, 128, 0, 0]),
        indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
      },
    ],
  };
}
function query(ground: ResidentGround, x: number, z: number, radius: number) {
  const result: GroundBlock[] = [];
  ground.nearby(x, z, radius, (b) => result.push(b));
  return result;
}

describe("Driving | resident, outward-facing surfaces", () => {
  it("interpolates actual planes at a remote signed seam in either owner order", () => {
    const base = { x: -7231, z: 6000 };
    const x = base.x * 128,
      z = base.z * 128;
    const pieces = [-1, 0].map((dx) => ({
      ...sheet(String(dx), "terrain", 2, "soil", 8),
      at: { x: x + dx * 128, y: 2, z },
    }));
    const ground = new ResidentGround({ center: base, radius: 1, instances: pieces });
    const seam = ground.sample(x, z + 64);
    expect(seam?.y).toBeCloseTo(6, 8);
    expect(seam?.nz).toBeCloseTo(-1 / Math.sqrt(257), 8);
    expect(ground.sample(x - 0.025, z + 64)).toEqual({ ...seam, x: x - 0.025 });
    expect(ground.sample(x + 0.025, z + 64)).toEqual({ ...seam, x: x + 0.025 });
    ground.replace({ center: base, radius: 1, instances: pieces.slice().reverse() });
    expect(ground.sample(x, z + 64)).toEqual(seam);
    expect(ground.sample(x - 128.01, z + 64)).toBeUndefined();
  });

  it("selects the right deck; excludes paint, water, unready cells, survey and detached apron", () => {
    const soil = sheet("bed"),
      bridge = sheet("deck", "bridge", 6, "routes:road");
    const halo = sheet("visual", "survey", 20, "routes:road");
    const paint = sheet("paint", "bridge", 6.002, "routes:paint");
    const wet = sheet("basin", "water", 0.5);
    const frame = { ...ordinary([bridge, soil, halo, paint]), surround: [halo], apron: halo };
    const ground = new ResidentGround(frame);
    expect(ground.sample(25, 48)).toMatchObject({ kind: "road", y: 6 });
    expect(ground.sample(25, 48, 0)).toMatchObject({ kind: "terrain", y: 0 });
    expect(ground.covers(3, 3, 3)).toBe(true);
    expect(ground.covers(125, 3, 3)).toBe(false);
    expect(ground.covers(64, 64, -1)).toBe(false);
    expect(ground.sample(128, 48)).toBeUndefined();
    expect(ground.sample(-0.01, 48)).toBeUndefined();
    ground.replace(ordinary([soil, wet, bridge]));
    expect(ground.sample(25, 48, 0)).toBeUndefined();
    expect(ground.sample(25, 48, 6)?.kind).toBe("road");
    ground.replace(ordinary([soil, wet]));
    expect(ground.spawn(1, 2)).toBeUndefined();
    ground.replace(ordinary([sheet("narrow", "road", 0.1, "routes:verge")]));
    expect(ground.sample(25, 48)?.kind).toBe("road");
  });

  it("queries rotated asymmetric boxes once, excludes soft foliage and released game props", () => {
    const stock = {
      ...sheet("stool", "bench", 0, "metal", 2),
      yaw: Math.PI / 2,
      at: { x: 20, y: 0, z: 90 },
      contact: { kind: "breakaway" as const, speed: 3 },
    };
    const frame = ordinary([stock, sheet("bed"), sheet("leaf", "grass")]);
    const ground = new ResidentGround(frame);
    const bodies = query(ground, 64, 64, 30);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({
      id: "stool",
      breakSpeed: 3,
      halfWidth: 64,
      halfLength: 64,
      yMin: 0,
      yMax: 2,
    });
    expect(bodies[0]?.x).toBeCloseTo(84);
    expect(bodies[0]?.z).toBeCloseTo(26);
    expect(ground.release(stock.id)).toBe(true);
    ground.replace(frame);
    expect(query(ground, 64, 64, 30)).toEqual([]);
    for (let i = 1; i < 256; i++) expect(ground.release("actor" + String(i))).toBe(true);
    expect(ground.release("overflow")).toBe(false);
    expect(ground.release(stock.id)).toBe(true);
    ground.dispose();
    expect(ground.sample(32, 32)).toBeUndefined();
    expect(ground.stats.blocks).toBe(0);
    ground.replace(frame);
    expect(query(ground, 64, 64, 30)).toHaveLength(1);
  });

  it("publishes only the exact finished candidate, including reversals and failed staging", () => {
    const active = ordinary([sheet("before")]);
    const next = ordinary([
      sheet("after", "terrain", 12),
      ...Array.from({ length: 40 }, (_, i) => sheet(String(i), "grass")),
    ]);
    const ground = new ResidentGround(active);
    const stale = ground.prepare(next);
    expect(stale.next().done).toBe(false);
    expect(() => {
      ground.commit(next);
    }).toThrow(/not ready/);
    ground.cancel();
    expect(stale.next().done).toBe(true);
    expect(ground.sample(64, 64)?.y).toBe(0);
    const work = ground.prepare(next);
    expect([...work].length).toBeGreaterThan(0);
    expect(() => {
      ground.commit({ ...next });
    }).toThrow(/not ready/);
    expect(ground.sample(64, 64)?.y).toBe(0);
    ground.commit(next);
    expect(ground.sample(64, 64)?.y).toBe(12);
    expect(() => {
      ground.replace(ordinary(Array.from({ length: 300 }, (_, i) => sheet(String(i)))));
    }).toThrow(/budget/);
    expect(ground.sample(64, 64)?.y).toBe(12);
  });

  it("requires the actual roof clearance and the first tick's full contact lease", () => {
    const ground = new ResidentGround(
      ordinary([sheet("base"), sheet("overhead", "building", 3.1, "steel", 0.15)]),
    );
    expect(ground.spawn(1.2, 6, undefined, 2.9)).toBeDefined();
    expect(ground.spawn(1.2, 6, undefined, 4.3)).toBeUndefined();
    expect(ground.spawn(1.2, 6, undefined, NaN)).toBeUndefined();
    ground.replace(ordinary([sheet("base")]));
    const pose = ground.spawn(1.2, 6, { x: 3, z: 64 }, 4.3);
    if (!pose) throw Error("Expected an alternative launch in the same foreground");
    expect(ground.covers(pose.x, pose.z, Math.hypot(1.2, 6, 4.3) + 2)).toBe(true);
  });

  it("uses real lane centres ahead of sidewalks and rejects an obstructed footprint", () => {
    const pavement = sheet("lane", "road", 0.08, "routes:road");
    const duplicate = {
      ...pavement,
      meshes: pavement.meshes.map((m) => ({
        ...m,
        positions: new Float32Array([
          0, 0, 0, 0, 0, 128, 128, 0, 128, 0, 0, 0, 128, 0, 128, 128, 0, 0,
        ]),
        indices: new Uint16Array([0, 1, 2, 3, 4, 5]),
      })),
    };
    const tree = {
      ...sheet("tree", "tree"),
      at: { x: 64.9, y: 0, z: 64.6 },
      params: { trunkRadius: 0.18, height: 9 },
    };
    const ground = new ResidentGround(ordinary([duplicate, sheet("base")]));
    expect(ground.spawn(0.95, 2, { x: 56, z: 57 })).toEqual({ x: 64, z: 64, y: 0.08, yaw: 0 });
    ground.replace(ordinary([duplicate, tree]));
    const next = ground.spawn(0.95, 2);
    expect(next).toBeDefined();
    expect(next).not.toMatchObject({ x: 64, z: 64 });
    expect(query(ground, 64.9, 64.6, 1)).toMatchObject([{ halfWidth: 0.18, halfLength: 0.18 }]);
  });
});

it("preserves both native diagonals without bridging a missing soil cell", () => {
  const land = sheet("cut");
  const mesh = land.meshes[0];
  if (!mesh) throw Error("Missing mesh");
  const regular = {
    ...land,
    meshes: [
      {
        ...mesh,
        positions: new Float32Array([4, 1, 0, 4, 1, 4, 8, 1.5, 0, 8, 1, 4]),
        indices: new Uint16Array([0, 1, 2, 2, 1, 3]),
      },
    ],
  };
  const active = new ResidentGround(ordinary([regular]));
  expect(active.sample(5, 1)?.y).toBeCloseTo(1.125, 8);
  expect(active.sample(7, 3)?.y).toBeCloseTo(1.125, 8);
  expect(active.sample(5, 1)?.nx).toBeLessThan(0);
  expect(active.sample(7, 3)?.nz).toBeGreaterThan(0);
  expect(active.sample(10, 1)).toBeUndefined();
  expect(active.sample(5, 1, 0)).toBeUndefined();
  expect(active.stats.references).toBe(0);
});

const field = (role: "field" | "forest"): VectorMap => ({
  version: 1,
  seed: 49812,
  mode: "exterior",
  context: { density: 0.8 },
  features: [
    {
      kind: "area",
      role,
      id: "outside",
      points: [
        { x: -330, z: -200 },
        { x: 370, z: -210 },
        { x: 300, z: 330 },
        { x: -260, z: 200 },
      ],
    },
  ],
});
async function native(map: VectorMap, page: XZ) {
  const source = openVectorGeneration(map);
  const result = await source.page({ page, lod: 2 });
  expect(result.issues).toEqual([]);
  const instances = result.instances.slice();
  for (const address of result.dependencies) {
    const owner = await source.page({ page: address, lod: 2, crop: windowBounds(page, 0) });
    expect(owner.issues).toEqual([]);
    instances.push(...owner.instances);
  }
  return { center: page, radius: 0 as const, instances };
}

/** @param ground - Real, already prepared foreground. @param body - Car body preset.
 * Exercise the same four station IDs through the gallery rig, native timestep,
 * sampled surfaces and mechanism compiler. A spawn-only check cannot catch a
 * disconnected drivetrain, disappearing support or vehicle model mismatch. */
async function driveOn(ground: ResidentGround, body: string) {
  const card = gallery.find((item) => item.id === "modern-car");
  const values = card?.presets.find((preset) => preset.values.body === body)?.values;
  if (!card || !values) throw Error("Missing automobile fixture");
  const model = await card.build({ ...values, lod: "mid" });
  const rig = vehicleChassis(model);
  if (!rig || !model.mechanisms) throw Error("No installed running gear");
  const start = ground.spawn(rig.halfWidth, rig.halfLength);
  if (!start) throw Error("No clear launch for installed rig");
  const controls = compileVehicleDrive(model.mechanisms);
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const car = await DrivePhysics.create(rig, start, undefined, {}, new Uint8Array(bytes).buffer);
  try {
    const forward = { throttle: 1, steering: 0 };
    for (let i = 0; i < 480; i++) {
      if (!car.step(1 / 120, forward, ground)) throw Error("Unexpected drive hold");
    }
    const end = car.sample();
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(5);
    expect(end.distanceMetres).toBeGreaterThan(5);
    expect(controls.sample(end).size).toBeGreaterThanOrEqual(6);
    expect(Object.keys(end.compressionMetres).sort()).toEqual([...controls.stations.keys()].sort());
    const support = ground.sample(end.x, end.z, end.y);
    if (!support) throw Error("No final support");
    expect(Math.abs(end.y - support.y)).toBeLessThan(0.25);
  } finally {
    car.dispose();
  }
}

describe("Driving | generated foreground", () => {
  for (const role of ["forest", "field"] as const)
    it(
      "finds actual dry support without requiring a street in " + role,
      async () => {
        const frame = await native(field(role), center);
        const ground = new ResidentGround(frame);
        const start = ground.spawn(1, 2.25);
        if (!start) throw Error("No dry clear start");
        expect(ground.sample(start.x, start.z)?.kind).toBe("terrain");
        expect(query(ground, start.x, start.z, 1)).toEqual([]);
        if (role === "forest") {
          const tree = frame.instances.find(
            (i) => i.classId === "tree" && i.at.x > 4 && i.at.z > 4 && i.at.x < 124 && i.at.z < 124,
          );
          if (!tree) throw Error("Missing forest tree");
          expect(
            query(ground, tree.at.x, tree.at.z, 0).find((b) => b.id === tree.id)?.halfWidth,
          ).toEqual(tree.params?.trunkRadius);
        }
        expect(ground.stats.faces).toBeLessThan(12_000);
        expect(ground.stats.references).toBeLessThan(40_000);
        expect(
          new ResidentGround({ ...frame, instances: frame.instances.reverse() }).spawn(1, 2.25),
        ).toEqual(start);
        await driveOn(ground, role === "forest" ? "coupe" : "van");
      },
      20_000,
    );
  it("starts on a built Metropolis roadway with local building proxies and no visual halo", async () => {
    const map = examples[0]?.map;
    if (!map) throw Error("Missing exterior fixture");
    const frame = await native(map, center);
    const ground = new ResidentGround(frame);
    const start = ground.spawn(1, 2.25);
    if (!start) throw Error("No city start");
    expect(ground.sample(start.x, start.z)?.kind).toBe("road");
    const local = query(ground, start.x, start.z, 5);
    expect(local.length).toBeLessThan(ground.stats.blocks);
    const bodies = query(ground, 64, 64, 90);
    expect(bodies.some((b) => b.yMax - b.yMin > 3 && b.halfWidth > 2)).toBe(true);
    expect(ground.stats.references).toBeLessThan(40_000);
    await driveOn(ground, "sedan");
  }, 20_000);
});
