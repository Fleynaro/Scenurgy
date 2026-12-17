import { createResolver, openVectorGeneration, type Instance, type XYZ } from "@scenurgy/generation-pack";
import { beforeAll, describe, expect, it } from "vitest";
import { standAt, stepWalk, type WalkPose } from "../../../apps/client/games/city/walk";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const owner = { x: 0, z: -2 };
const lot = JSON.stringify(["streets", "~auto:0:0:region", "parcel", 1, -1, "s", 1]);
const context = { era: "modern", region: "russia", density: 0.71, cost: 0.42, urbanDetail: 0.85, warmth: 0.46 } as const;

function finish<T>(job: Generator<unknown, T>): T {
  for (;;) { const r = job.next(); if (r.done) return r.value; }
}

function walkTo(ground: ResidentGround, start: WalkPose, target: XYZ) {
  let pose = start, maximum = 0, count = 0;
  while (count++ < 460 && Math.hypot(target.x - pose.x, target.z - pose.z) > 0.025) {
    const yaw = Math.atan2(target.x - pose.x, target.z - pose.z);
    const next = stepWalk(ground, pose, { right: 0, forward: 1, yaw, running: false }, 1 / 120);
    if (next.blocked || next.waiting) throw Error("Native walkway interrupted at " + JSON.stringify(next));
    maximum = Math.max(maximum, Math.abs(next.y - pose.y));
    pose = next;
  }
  expect(Math.hypot(target.x - pose.x, target.z - pose.z)).toBeLessThanOrEqual(0.025);
  expect(pose.y).toBeCloseTo(target.y, 4);
  return { pose, maximum };
}

const blockers = (ground: ResidentGround, point: XYZ) => {
  const result: GroundBlock[] = [];
  ground.nearby(point.x, point.z, 0.05, b => result.push(b));
  return result;
};

describe("signed native Russian walk-up porch contact", () => {
  let instances: readonly Instance[], ground: ResidentGround;
  beforeAll(async () => {
    const world = openVectorGeneration({ version: 1, seed: 162, mode: "exterior", context, features: [] });
    const result = await world.page({ page: owner, lod: 1 });
    expect(result.issues).toEqual([]);
    instances = result.instances;
    ground = new ResidentGround({ center: owner, radius: 0, instances });
  }, 24_000);

  it("walks both existing entrances all the way from original pavement and back, without entering the shell", () => {
    const paths = instances.filter(p => p.id.startsWith(lot + ":inward-block:spur"));
    const wings = instances.filter(p => p.id.startsWith(lot + ":inward-block:bar") &&
      p.providerId === "russia.khrushchyovka");
    expect(paths).toHaveLength(4);
    expect(wings).toHaveLength(2);
    const courses: string[] = [];
    for (const wing of wings) {
      const fit = finish(walkUpContact(wing));
      if (!fit) throw Error("Incomplete native porch inventory");
      const stairs = [...fit.byMesh.values()].flat();
      for (const landing of stairs.filter(p => p.id.endsWith(".landing"))) {
        const stem = landing.id.slice(0, -"landing".length);
        const members = stairs.filter(p => p.id.startsWith(stem));
        const front = Math.max(...members.map(p => p.max[2]));
        const x = (landing.min[0] + landing.max[0]) / 2;
        const toe = offset(wing.at, wing.yaw, x, front + 0.04);
        if (!paths.some(path => {
          const q = relative(path.at, path.yaw, toe);
          return Math.abs(q.x) < Number(path.params?.width) / 2 &&
            Math.abs(q.z) < Number(path.params?.depth) / 2;
        })) continue;
        const start = offset(wing.at, wing.yaw, x, front + 0.47);
        const y = ground.sample(start.x, start.z, wing.at.y);
        if (!y || y.kind !== "walk") throw Error("Missing native approach pavement");
        const from = standAt(ground, { ...start, y: y.y, yaw: wing.yaw + Math.PI });
        if (!from) throw Error("Blocked native approach");
        const landingPoint = offset(wing.at, wing.yaw, x, landing.min[2] + 0.46);
        const up = walkTo(ground, from, { ...landingPoint, y: wing.at.y + landing.max[1] });
        const down = walkTo(ground, up.pose, from);
        expect(up.maximum).toBeCloseTo(0.4 / 3, 5);
        expect(down.maximum).toBeCloseTo(up.maximum, 5);
        const cap = offset(wing.at, wing.yaw, x, (fit.lowFront + fit.highFront) / 2);
        const overhang = blockers(ground, { ...cap, y: up.pose.y }).find(
          b => b.id === JSON.stringify([wing.id, "overhang"]),
        );
        expect(overhang?.yMin ?? -Infinity).toBeGreaterThan(up.pose.y + 1.85);
        const wall = offset(wing.at, wing.yaw, x, landing.min[2] + 0.06);
        expect(standAt(ground, { ...wall, y: up.pose.y, yaw: wing.yaw })).toBeUndefined();
        const flank = offset(wing.at, wing.yaw, landing.max[0] + 0.14, landing.min[2] + 0.46);
        expect(ground.sample(flank.x, flank.z, wing.at.y)?.y ?? -Infinity).toBeLessThan(up.pose.y - 0.1);
        for (const tread of members) {
          const p = offset(wing.at, wing.yaw, (tread.min[0] + tread.max[0]) / 2,
            (tread.min[2] + tread.max[2]) / 2);
          const solid = blockers(ground, { ...p, y: wing.at.y }).find(
            b => b.id === JSON.stringify([wing.id, tread.id]),
          );
          if (!solid) throw Error("A real stair lost its solid chassis/camera proxy");
          expect(solid.yMax).toBeCloseTo(wing.at.y + tread.max[1], 5);
        }
        courses.push(wing.id);
      }
    }
    expect(courses.sort()).toEqual([lot + ":inward-block:bar-1", lot + ":inward-block:bar1"]);
  });

  it("keeps the original vehicle lane and declines partial or unsupported stair inventory", async () => {
    const drive = instances.find(p => p.id === lot + ":inward-block:drive");
    expect(drive?.params?.width).toBe(5.6);
    const pave = drive?.meshes.find(p => p.material === "service-lane");
    if (!drive || !pave) throw Error("Missing original native lane");
    let tested = 0;
    for (let k = 0; k + 2 < pave.indices.length; k += 3) {
      const a = 3 * Number(pave.indices[k]), b = 3 * Number(pave.indices[k + 1]);
      const c = 3 * Number(pave.indices[k + 2]), p = pave.positions;
      if (Math.abs(Number(p[a + 1]) - Number(p[b + 1])) > 0.001 ||
          Math.abs(Number(p[a + 1]) - Number(p[c + 1])) > 0.001) continue;
      const point = offset(drive.at, drive.yaw, (Number(p[a]) + Number(p[b]) + Number(p[c])) / 3,
        (Number(p[a + 2]) + Number(p[b + 2]) + Number(p[c + 2])) / 3);
      const y = drive.at.y + Number(p[a + 1]);
      if (!ground.covers(point.x, point.z, 0.1)) continue;
      expect(ground.sample(point.x, point.z, y)).toMatchObject({ kind: "road" });
      expect(blockers(ground, { ...point, y }).filter(b => b.walkTread)).toEqual([]);
      tested++;
    }
    expect(tested).toBeGreaterThan(2);

    const stock = instances.find(p => p.id === lot + ":inward-block:bar1");
    if (!stock) throw Error("Missing signed old wing");
    const partial = { ...stock, meshes: stock.meshes.map(mesh => ({ ...mesh,
      surfaces: mesh.surfaces?.filter(s => s.part !== "front.s0.f1.core.entrance.landing") ?? [],
    })) };
    const resolve = createResolver([], { domain: "exterior" });
    const { asset } = await resolve({
      id: "high-plinth-control", classId: "apartment", providerId: "russia.khrushchyovka",
      seed: 42, lod: 1, params: { sections: 2, plinth: 0.82 }, context,
    });
    if (!asset) throw Error("Actual higher-plinth control did not build");
    const high = { ...asset, id: "higher-old-porch", at: stock.at, yaw: stock.yaw } satisfies Instance;
    for (const control of [partial, high, { ...stock, providerId: "unverified.walk-up" }]) {
      expect(finish(walkUpContact(control))).toBeUndefined();
      const intact = [...obstacles(control, new WeakMap())].filter((p): p is GroundBlock => !!p);
      expect(intact).toHaveLength(1);
      expect(intact[0]).toMatchObject({ id: control.id });
    }
  }, 24_000);
});
