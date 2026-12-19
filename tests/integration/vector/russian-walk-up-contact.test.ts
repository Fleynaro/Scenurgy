import { createResolver, openVectorGeneration, type Instance, type XYZ } from "@scenurgy/generation-pack";
import { beforeAll, describe, expect, it } from "vitest";
import { standAt, stepWalk, type WalkPose } from "../../../apps/client/games/city/walk";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { walkUpContact } from "../../../apps/client/games/drive/walk-up-contact";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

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
      if (fit?.mode !== "continuous") throw Error("Incomplete native porch inventory");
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

describe("bounded native Stalinka and Brezhnevka street entrances", () => {
  const centre = { x: 0, z: 0 }, west = { x: -1, z: 0 };
  const established = [
    { owner: centre, id: address("~auto:0:0:region", "parcel", 0, 0, "n", 1),
      provider: "russia.stalinka", rises: 3, height: 0.35 },
    { owner: west, id: address("~auto:0:0:region", "parcel", -3, -1, "e", 1),
      provider: "russia.brezhnevka", rises: 4, height: 0.6 },
  ] as const;

  /** @param home - Installed apartment carrying real stair index ranges.
   * @returns One straight exterior route, running from grade to its upper landing. */
  function route(home: Instance) {
    const fit = finish(walkUpContact(home));
    if (fit?.mode !== "strips") throw Error("No proved street staircase: " + home.id);
    const strip = fit.strips[0];
    if (!strip) throw Error("No measured strip");
    const steps = [...fit.byMesh.values()].flat().filter(p => p.id.startsWith(strip.id + "."));
    const landing = steps.find(p => /\.(stoop|platform)$/.test(p.id));
    if (!landing) throw Error("No proved upper landing");
    const x = (strip.minX + strip.maxX) / 2, toe = Math.max(...steps.map(step => step.max[2]));
    const at = (u: number, z: number) => offset(home.at, home.yaw, u, z);
    return { fit, strip, steps, landing, toe, x, at,
      start: at(x, toe + 0.48),
      end: { ...at(x, Math.max(landing.min[2] + 0.55, strip.lowFront + 0.42)),
        y: home.at.y + landing.max[1] } };
  }

  /** @param body - Native OBB emitted by the staging solver. @param pt - Global position.
   * @returns Solid-volume containment, intentionally independent of pedestrian sweep. */
  function occupies(body: GroundBlock, pt: XYZ) {
    const local = relative(body, body.yaw, pt);
    return Math.abs(local.x) < body.halfWidth && Math.abs(local.z) < body.halfLength &&
      pt.y > body.yMin && pt.y < body.yMax;
  }

  for (const lod of [0, 1, 2] as const) {
    it(`walks real city flights both ways and keeps shell, side/frontage and chassis contact at LOD ${lod}`, async () => {
      const map = russiaWorldExamples.find(item => item.map.seed === 101)?.map;
      if (!map) throw Error("Missing native reference map");
      const world = openVectorGeneration(map);
      const packets = await Promise.all([centre, west].map(page => world.page({ page, lod })));
      for (const packet of packets) expect(packet.issues).toEqual([]);
      const instances = packets.flatMap(packet => packet.instances);
      for (const pick of established) {
        const home = instances.find(item => item.id === pick.id);
        expect(home?.providerId).toBe(pick.provider);
        if (!home) throw Error("Missing original installed apartment");
        const ground = new ResidentGround({ center: pick.owner, radius: 1, instances });
        const r = route(home);
        expect(r.steps).toHaveLength(pick.rises);
        expect(r.end.y - home.at.y).toBeCloseTo(pick.height, 5);
        const bed = ground.sample(r.start.x, r.start.z, home.at.y);
        expect(bed?.kind).toBe("walk");
        const from = bed && standAt(ground, { ...r.start, y: bed.y, yaw: home.yaw + Math.PI });
        if (!from) throw Error("Missing open street approach");
        expect(r.end.y - from.y).toBeCloseTo(pick.height, 5);
        const up = walkTo(ground, from, r.end);
        const down = walkTo(ground, up.pose, from);
        expect(up.maximum).toBeCloseTo(pick.height / pick.rises, 5);
        expect(down.maximum).toBeCloseTo(up.maximum, 5);

        const boxes = [...obstacles(home, new WeakMap())].filter((b): b is GroundBlock => !!b);
        const old = [...obstacles({ ...home, providerId: "unqualified" }, new WeakMap())]
          .find((b): b is GroundBlock => !!b);
        if (!old) throw Error("Missing unmodified conservative body");
        const shell = { ...r.at(r.x, r.strip.lowFront - 0.12), y: r.end.y + 0.1 };
        const flank = { ...r.at(r.strip.maxX + 0.38, r.landing.max[2] - 0.08), y: r.end.y + 0.1 };
        const overhead = { ...r.end, y: home.at.y + r.strip.cut + 0.1 };
        expect(occupies(old, r.end)).toBe(true);
        expect(boxes.filter(b => !b.walkTread).some(b => occupies(b, r.end))).toBe(false);
        for (const p of [shell, flank, overhead]) {
          expect(occupies(old, p)).toBe(true);
          expect(boxes.some(b => occupies(b, p))).toBe(true);
        }
        expect(standAt(ground, { ...shell, yaw: home.yaw })).toBeUndefined();
        expect(ground.sample(flank.x, flank.z, home.at.y + pick.height)?.y)
          .toBeLessThan(r.end.y - 0.08);
        for (const step of r.steps) {
          const point = r.at((step.min[0] + step.max[0]) / 2, (step.min[2] + step.max[2]) / 2);
          const height = home.at.y + step.max[1];
          expect(ground.sample(point.x, point.z, height)?.y).toBeCloseTo(height, 5);
          const chassis = blockers(ground, { ...point, y: height - 0.04 })
            .find(b => b.id === JSON.stringify([home.id, step.id]));
          expect(chassis?.walkTread).toBe(true);
          expect(chassis?.yMax).toBeCloseTo(height, 5);
          if (!chassis) throw Error("Missing solid stair member");
          expect(occupies(chassis, { ...point, y: height - 0.04 })).toBe(true);
        }
      }
    }, 40_000);
  }

  it("uses the same toe, support and blockers as a native stair spans two negative-X owners", async () => {
    const a = { x: -2, z: 0 }, b = { x: -1, z: 0 }, edgeX = -128;
    const source = "Border-entry";
    const world = openVectorGeneration({ version: 1, seed: 176, mode: "exterior",
      context: { ...context, density: 0 },
      features: [
        { id: "Border-town", kind: "area", role: "city", points: [
          { x: -240, z: 8 }, { x: -32, z: 8 }, { x: -32, z: 120 }, { x: -240, z: 120 },
        ] },
        { id: source, kind: "point", role: "object", at: { x: -136.07, z: 64 },
          yaw: Math.PI / 2, need: { classId: "apartment", providerId: "russia.brezhnevka",
            params: { sections: 1, bays: 1, floors: 5, depth: 12.4, coreStep: 0,
              porchDepth: 1.52, doorWidth: 1.06, plinth: 0.6, steps: 0.16, annexDepth: 0 } } },
      ],
    });
    const [left, right] = await Promise.all([world.page({ page: a, lod: 1 }), world.page({ page: b, lod: 1 })]);
    expect(left.issues).toEqual([]);
    expect(right.issues).toEqual([]);
    const home = left.instances.find(item => item.source === source);
    if (!home) throw Error("Missing signed owner");
    expect(right.instances.some(item => item.source === source)).toBe(false);
    const r = route(home);
    expect(r.start.x).toBeGreaterThan(edgeX + 0.2);
    expect(r.end.x).toBeLessThan(edgeX - 0.2);
    const seamStep = r.steps.find(s => r.at(0, s.min[2]).x < edgeX - 0.03 &&
      r.at(0, s.max[2]).x > edgeX + 0.03);
    if (!seamStep) throw Error("The authored seam must cut the indexed tread itself");

    const stock = [...left.instances, ...right.instances];
    const g = new ResidentGround({ center: b, radius: 1, instances: stock });
    const y = home.at.y + seamStep.max[1];
    const observe = () => [-0.025, 0, 0.025].map(dx => {
      const pt = { x: edgeX + dx, z: r.start.z, y };
      expect(g.sample(pt.x, pt.z, y)).toMatchObject({ kind: "walk" });
      expect(g.sample(pt.x, pt.z, y)?.y).toBeCloseTo(y, 5);
      const stair = blockers(g, pt).find(s => s.id === JSON.stringify([home.id, seamStep.id]));
      if (!stair) throw Error("Missing signed stair proxy");
      return { position: pt, stair };
    });
    const before = observe();
    const bed = g.sample(r.start.x, r.start.z, home.at.y);
    const start = bed && standAt(g, { ...r.start, y: bed.y, yaw: home.yaw + Math.PI });
    if (!start) throw Error("Missing signed approach grade");
    const arrival = walkTo(g, start, r.end);
    expect(arrival.maximum).toBeLessThanOrEqual(0.21);
    g.replace({ center: a, radius: 1, instances: stock.slice().reverse() });
    expect(observe()).toEqual(before);
    expect(walkTo(g, arrival.pose, start).pose.y).toBeCloseTo(start.y, 5);
  }, 30_000);

  it("keeps a closed Far door without steps, and refuses omitted, overlapped, or elevated runs", async () => {
    const resolve = createResolver([], { domain: "exterior" });
    const far = async (id: string, providerId: string, params: NonNullable<Instance["params"]>) => {
      const { asset } = await resolve({ id, classId: "apartment", providerId, seed: 399, lod: 2, context, params });
      if (!asset) throw Error("Missing actual Far control");
      return { ...asset, id, at: { x: 0, y: 0, z: 0 }, yaw: 0 } satisfies Instance;
    };
    const door = await far("flat-door", "russia.stalinka", {
      sections: 1, flankBays: 2, floors: 4, corner: "none", plinth: 0.15, step: 0.2,
    });
    const ranges = door.meshes.flatMap(m => m.surfaces ?? []);
    expect(ranges.some(r => r.partType === "russia:EntranceDoor")).toBe(true);
    expect(ranges.some(r => r.partType === "russia:StairTread")).toBe(false);

    const proved = await far("treads", "russia.brezhnevka", {
      sections: 1, floors: 6, coreStep: 0, plinth: 0.6, steps: 0.16, annexDepth: 0,
    });
    expect(route(proved).steps).toHaveLength(4);
    const moving = "section1.front.entry.step2";
    const altered = (axis: 1 | 2, amount: number): Instance => ({
      ...proved,
      meshes: proved.meshes.map((mesh) => {
        const member = mesh.surfaces?.find(r => r.part === moving);
        if (!member) return mesh;
        const positions = Float32Array.from(mesh.positions);
        const vertices = new Set(mesh.indices.slice(member.firstIndex, member.firstIndex + member.indexCount));
        for (const index of vertices)
          positions[3 * index + axis] = Number(positions[3 * index + axis]) + amount;
        return { ...mesh, positions };
      }),
    });
    const omitted = { ...proved, meshes: proved.meshes.map(mesh => ({
      ...mesh, surfaces: mesh.surfaces?.filter(r => r.part !== moving) ?? [],
    })) };
    for (const item of [door, omitted, altered(2, -0.07), altered(1, 0.08)]) {
      expect(finish(walkUpContact(item))).toBeUndefined();
      const whole = [...obstacles(item, new WeakMap())].filter(Boolean);
      expect(whole).toHaveLength(1);
      expect(whole[0]).toMatchObject({ id: item.id });
      expect(whole[0]).not.toHaveProperty("walkTread");
    }
  }, 15_000);
});
