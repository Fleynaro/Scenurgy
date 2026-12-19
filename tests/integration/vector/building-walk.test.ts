import type { DriveGround } from "../../../apps/client/games/drive/contact";
import { flyRocket, localImpact } from "../../../apps/client/games/city/projectile";
import { fallingStock } from "../../../apps/client/games/city/collapse";
import { packBreach, restoreBreach } from "../../../apps/client/generation/breach-packet";
import { measureBuilding } from "../../../apps/client/generation/packet";
import { remnant } from "../../../apps/client/games/drive/building-contact";
import { breachBuilding, cladPost } from "@scenurgy/asset-runtime";
import { describe, it, expect } from "vitest";
import { createResolver, type Instance } from "@scenurgy/generation-pack";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { standAt, stepWalk, type WalkPose } from "../../../apps/client/games/city/walk";

/** @param yaw - Parcel rotation from +Z. @param rear - Whether the entrance faces the yard.
 * @param lod - Native request tier. @returns Placed lease, walk chart and solver. */
async function fixture(yaw: number, rear: boolean, lod: 0 | 1 | 2) {
  const resolve = createResolver([], { domain: "exterior" });
  const { asset, issue } = await resolve({
    id: "walk",
    classId: "apartment",
    providerId: "russia.khrushchyovka",
    seed: 476,
    lod,
    context: { era: "modern", region: "russia" },
    params: {
      sections: 1,
      floors: 3,
      bays: 2,
      plinth: 0.72,
      depth: 11.4,
      coreWidth: 2.8,
      storeyHeight: 2.8,
      interior: true,
      entranceSide: rear ? "rear" : "front",
    },
  });
  if (!asset) throw Error(JSON.stringify(issue));
  const item: Instance = { ...asset, id: "home", yaw, at: { x: 52, y: 5, z: 65 } };
  const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
  const angle = yaw + (rear ? Math.PI : 0);
  const at = (x: number, inward: number) => {
    const z = 5.41 - inward;
    return {
      x: item.at.x + x * Math.cos(angle) + z * Math.sin(angle),
      z: item.at.z + z * Math.cos(angle) - x * Math.sin(angle),
    };
  };
  const walk = route(ground, at);
  return { item, ground, walk, at };
}

describe("walkable building packets", () => {
  it("keeps a failed interior survey closed and never stages it over active contacts", async () => {
    const { item, ground, at } = await fixture(0, false, 2);
    const porch = { ...at(0, -0.9), y: 5.72, yaw: 0 };
    const partial = {
      ...item,
      meshes: item.meshes.map((m) => ({
        ...m,
        surfaces: m.surfaces?.filter((r) => r.partType !== "russia:Partition") ?? [],
      })),
    };
    const frame = { center: { x: 0, z: 0 }, radius: 0 as const, instances: [partial] };
    const work = ground.prepare(frame);
    work.next();
    ground.cancel();
    expect(() => {
      ground.commit(frame);
    }).toThrow();
    expect(standAt(ground, porch)).toBeDefined();
    ground.replace(frame);
    expect(standAt(ground, porch)).toBeUndefined();
    expect(ground.stats.blocks).toBe(1);
    ground.dispose();
  }, 20000);
  it("opens a new passage through a solid apartment partition and removes the same rendered stock", async () => {
    const { item, ground, walk, at } = await fixture(0.65, false, 1);
    const start = standAt(ground, { ...at(2.0, 4.55), y: 5.72, yaw: 0.65 });
    if (!start) throw Error("No feet in the apartment hall");
    const stop = standAt(ground, { ...at(2.68, 4.55), y: 5.72, yaw: 0.65 });
    expect(stop).toBeUndefined();
    const cut = breachBuilding(item.meshes, { point: [2.68, 2.1, 5.41 - 4.55], radius: 1.75 });
    expect(cut.changed).toBeGreaterThan(0);
    expect(cut.panes).toBe(0);
    expect(cut.span).toBeUndefined();
    // Inspect the triangle coordinates, independently of the blocker solver.
    const crossing = (stock: Instance["meshes"]) =>
      stock.some((mesh) =>
        mesh.surfaces?.some((range) => {
          if (range.partType !== "russia:Partition") return false;
          for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j += 3) {
            const points = [0, 1, 2].map((n) => Number(mesh.indices[j + n]) * 3);
            if (
              points.every((k) => Math.abs(Number(mesh.positions[k]) - 2.68) < 0.1) &&
              Math.min(...points.map((k) => Number(mesh.positions[k + 1]))) < 1.6 &&
              Math.max(...points.map((k) => Number(mesh.positions[k + 1]))) > 1.6 &&
              Math.min(...points.map((k) => Number(mesh.positions[k + 2]))) < 0.86 &&
              Math.max(...points.map((k) => Number(mesh.positions[k + 2]))) > 0.86
            )
              return true;
          }
          return false;
        }),
      );
    expect(crossing(item.meshes)).toBe(true);
    expect(crossing(cut.meshes)).toBe(false);
    const measured = measureBuilding(cut.meshes, true);
    expect(measured.transfers.length).toBeGreaterThan(0);
    expect(measured.bytes).toBeLessThan(16 * 1024 * 1024);
    const first = cut.meshes[0];
    if (!first) throw Error("Lost unaffected wing");
    expect(() =>
      measureBuilding([{ ...first, indices: new Uint32Array([0, 1, 1e9]) }], true),
    ).toThrow();
    const damaged = remnant(item, cut.meshes);
    const frame = { center: { x: 0, z: 0 }, radius: 0 as const, instances: [damaged] };
    const original = ground.stats;
    const cancelledCook = ground.prepareBreach(frame, damaged);
    cancelledCook.next();
    ground.cancel();
    while (!cancelledCook.next().done) {
      /* stale work cannot stage a lease */
    }
    expect(() => {
      ground.commit(frame);
    }).toThrow();
    expect(ground.stats).toEqual(original);
    const staged = ground.prepareBreach(frame, damaged);
    while (!staged.next().done) {
      /* staged only */
    }
    expect(standAt(ground, { ...at(2.68, 4.55), y: 5.72, yaw: 0.65 })).toBeUndefined();
    ground.commit(frame);
    const complete = new ResidentGround(frame);
    expect(ground.stats).toEqual(complete.stats);
    complete.dispose();
    expect(walk(start, 4.3, 4.55).y).toBeCloseTo(5.732, 4);
    const next = breachBuilding(cut.meshes, { point: [2.68, 2.1, 1.3], radius: 1.85 });
    expect(crossing(next.meshes)).toBe(false);
    const cancelled = AbortSignal.abort();
    expect(() => breachBuilding(next.meshes, { point: [0, 1, 1], radius: 1 }, cancelled)).toThrow();
    ground.dispose();
  }, 20000);
  it("falls onto the next surviving room when a stationary player's slab is shot out", async () => {
    const { item, ground, at } = await fixture(-0.49, false, 1);
    const spot = at(4.3, 4.55);
    const start = standAt(ground, { ...spot, y: 5.72 + 5.6, yaw: 0 });
    if (!start) throw Error("No third-storey footing");
    expect(start.structural).toBe(true);
    const input = { forward: 0, right: 0, running: false, yaw: 0 };
    const idle = stepWalk(ground, start, input, 1 / 120);
    const delta = breachBuilding(item.meshes, {
      point: [4.3, start.y - item.at.y, 0.86],
      radius: 2.12,
    });
    const damaged = remnant(item, delta.meshes);
    ground.replace({ center: { x: 0, z: 0 }, radius: 0, instances: [damaged] });
    let pose = stepWalk(ground, idle, input, 1 / 120);
    expect(pose.y).toBeLessThan(start.y);
    expect(pose.elevated?.vy).toBeLessThan(0);
    for (let i = 0; i < 120; i++) pose = stepWalk(ground, pose, input, 1 / 120);
    expect(pose.y).toBeCloseTo(start.y - 2.8, 3);
    expect(pose.elevated).toBeUndefined();
    expect(pose.structural).toBe(true);
    expect(ground.sample(spot.x, spot.z, start.y)?.y).toBeCloseTo(pose.y);
    ground.dispose();
  }, 20000);
  it("loses a loaded facade bay after adjacent pier cuts, keeping the back of the slab", async () => {
    const { item, ground } = await fixture(0, false, 1);
    const first = breachBuilding(item.meshes, { point: [1.58, 2.1, 5.7], radius: 1.75 });
    expect(first.span).toBeUndefined();
    const next = breachBuilding(first.meshes, { point: [4.55, 2.1, 5.7], radius: 2.12 });
    expect(next.span).toBeDefined();
    expect(next.debris.length).toBeGreaterThan(2);
    expect(next.debris.length).toBeLessThanOrEqual(48);
    const front = () => ground.sample(55.8, 69, 11.4)?.y;
    const back = () => ground.sample(55.8, 61, 11.4)?.y;
    expect(front()).toBeCloseTo(11.332, 2);
    const rear = back();
    const damaged = remnant(item, next.meshes);
    ground.replace({ center: { x: 0, z: 0 }, radius: 0, instances: [damaged] });
    expect(front()).toBeLessThan(8);
    expect(back()).toBe(rear);
    const falling = fallingStock(ground);
    falling.admit(item, next);
    const samples = (offset: number) => {
      const points: number[][] = [];
      falling.present([offset, -offset], (_i, b, x, z, scale) => {
        if (scale) points.push([x + offset, b.y, z - offset]);
        expect(b.y).toBeGreaterThanOrEqual(b.floor);
      });
      return points;
    };
    const before = samples(0);
    expect(before).toHaveLength(next.debris.length);
    for (const [i, p] of samples(128).entries()) {
      expect(p[0]).toBeCloseTo(Number(before[i]?.[0]), 6);
      expect(p[2]).toBeCloseTo(Number(before[i]?.[2]), 6);
    }
    for (let i = 0; i < 120; i++) falling.step(1 / 120);
    expect(samples(0).some((p, i) => Number(p[1]) < Number(before[i]?.[1]) - 0.5)).toBe(true);
    for (let k = 0; k < 4; k++) falling.admit(item, next);
    expect(samples(0).length).toBeLessThanOrEqual(48);
    for (let i = 0; i < 900; i++) falling.step(1 / 120);
    expect(samples(0)).toEqual([]);
    expect(measureBuilding(next.meshes, true).bytes).toBeLessThan(16 * 1024 * 1024);
    ground.dispose();
  }, 20000);
  it.each([
    [0, false, 0],
    [1.41, true, 1],
    [-0.73, false, 2],
  ] as const)(
    "climbs and descends both flights at yaw %s rear %s tier %s",
    async (yaw, rear, lod) => {
      const { ground, walk, at } = await fixture(yaw, rear, lod);
      const from = standAt(ground, { ...at(0, -0.9), y: 5.72, yaw });
      if (!from) throw Error("Blocked porch");
      let pos = walk(from, 0, 0.93);
      expect(standAt(ground, { ...at(1.4, 1.65), y: 5.72, yaw })).toBeUndefined();
      for (let f = 1; f <= 2; f++) {
        pos = walk(pos, -0.7, 0.93);
        pos = walk(pos, -0.7, 4.7);
        expect(pos.y).toBeCloseTo(5.72 + (f - 0.5) * 2.8, 4);
        pos = walk(pos, 0.7, 4.7);
        pos = walk(pos, 0.7, 0.93);
        expect(pos.y).toBeCloseTo(5.72 + f * 2.8, 4);
        pos = walk(pos, 2.0, 0.93);
        pos = walk(pos, 2.0, 7);
        pos = walk(pos, 2.0, 0.93);
      }
      for (let f = 2; f > 0; f--) {
        pos = walk(pos, 0.7, 0.93);
        pos = walk(pos, 0.7, 4.7);
        pos = walk(pos, -0.7, 4.7);
        pos = walk(pos, -0.7, 0.93);
        expect(pos.y).toBeCloseTo(5.72 + (f - 1) * 2.8, 4);
      }
      pos = walk(pos, 0, 0.93);
      expect(walk(pos, 0, -0.9).y).toBeCloseTo(from.y);
      ground.dispose();
      expect(ground.sample(pos.x, pos.z, pos.y)).toBeUndefined();
    },
    20000,
  );
});

/** @param ground - Committed collision grid. @param at - Section chart in absolute metres.
 * @returns A pedestrian route probe using the live controller. */
function route(ground: DriveGround, at: (x: number, inward: number) => { x: number; z: number }) {
  /** @param start - Absolute feet. @param x - Chart lateral goal. @param z - Inward goal.
   * @returns Actual pose after 120 Hz pedestrian input. */
  const walk = (start: WalkPose, x: number, z: number) => {
    const goal = at(x, z);
    let pos = start;
    for (let i = 0; i < 600; i++) {
      if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 0.02) return pos;
      const heading = Math.atan2(goal.x - pos.x, goal.z - pos.z);
      const next = stepWalk(
        ground,
        pos,
        { right: 0, forward: 1, running: false, yaw: heading },
        1 / 120,
      );
      if (next.blocked || next.waiting) throw Error(JSON.stringify({ x, z, goal, next }));
      pos = next;
    }
    throw Error("No walking progress");
  };

  return walk;
}

it.each([0, 1, 2] as const)(
  "enters a stepped lift block past a shop and reaches an upper flat at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "lift",
      classId: "apartment",
      providerId: "russia.brezhnevka",
      lod,
      seed: 1938,
      context: { region: "russia", era: "modern" },
      params: {
        interior: true,
        sections: 2,
        bays: 2,
        bayWidth: 3.25,
        depth: 12,
        plinth: 0.8,
        coreWidth: 3.2,
        annexDepth: 2.5,
        floors: 4,
        storeyHeight: 2.88,
        stagger: 1.4,
        coreStep: -0.4,
        inset: 0.2,
        balconyDepth: 1.5,
        stairWindowOrder: "split",
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "lift", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    for (const sign of [-1, 1]) {
      const at = (x: number, inward: number) => ({
        x: 64 + sign * 8.1 + x,
        z: 64 + sign * 0.7 + 6 - 0.76 - inward,
      });
      const walk = route(ground, at);
      const start = standAt(ground, { ...at(0, -3.9), y: 0.8, yaw: Math.PI });
      if (!start) throw Error("No retail porch");
      let pos = walk(start, 0, 0.93);
      pos = walk(pos, 2.2, 0.93);
      pos = walk(pos, 2.2, -2.35);
      pos = walk(pos, 2.2, 0.93);
      pos = walk(pos, -0.8, 0.93);
      pos = walk(pos, -0.8, 4.7);
      pos = walk(pos, 0.8, 4.7);
      pos = walk(pos, 0.8, 0.93);
      pos = walk(pos, 2.2, 0.93);
      expect(walk(pos, 2.2, 5).y).toBeCloseTo(3.69);
    }
    ground.dispose();
  },
  20000,
);

it.each([
  [-1, 0],
  [1, 1],
  [-1, 2],
] as const)(
  "connects the %s corner, return and taller pavilion at tier %s",
  async (sign, lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "masonry",
      classId: "apartment",
      providerId: "russia.stalinka",
      lod,
      seed: 981,
      context: { region: "russia", era: "modern" },
      params: {
        interior: true,
        corner: sign < 0 ? "left" : "right",
        sections: 1,
        flankBays: 1,
        bayWidth: 3.5,
        pavilionBays: 4,
        wingBays: 3,
        depth: 12,
        plinth: 0.45,
        floors: 2,
        groundHeight: 4.2,
        storeyHeight: 3.45,
        extraFloors: 1,
        shopRate: 1,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "masonry", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, inward: number) => ({ x: 64 + sign * 12.25 + x, z: 64 + 5.72 - inward });
    const walk = route(ground, at);
    const from = standAt(ground, { ...at(0, -0.96), y: 0.45, yaw: Math.PI });
    if (!from) throw Error("No corner porch");
    let pos = walk(from, 0, 0.93);
    for (const y of [4.65, 8.1]) {
      pos = walk(pos, -0.875, 0.93);
      pos = walk(pos, -0.875, 5.9);
      pos = walk(pos, 0.875, 5.9);
      pos = walk(pos, 0.875, 0.93);
      expect(pos.y).toBeCloseTo(y);
      if (y === 4.65) {
        pos = walk(pos, 2.44, 0.93);
        for (const z of [7, 13, 18, 20, 14, 8, 0.93]) pos = walk(pos, 2.44, z);
        expect(pos.y).toBeCloseTo(y + 0.01);
      }
    }
    ground.dispose();
  },
  20000,
);

it.each(["historic", "civic-commercial"])(
  "connects offset portals, transfers and public rooms in %s",
  async (family) => {
    const civic = family === "civic-commercial";
    const resolve = createResolver([], { domain: "exterior" });
    for (const lod of [0, 1, 2] as const) {
      const { asset, issue } = await resolve({
        id: "row",
        classId: "commercial",
        providerId: "russia." + family,
        lod,
        seed: 1234,
        context: { region: "russia", era: "modern" },
        params: {
          interior: true,
          bays: 5,
          bayWidth: 3.2,
          depth: 12,
          plinth: 0.5,
          floors: 3,
          groundHeight: 4.2,
          storeyHeight: 3.5,
          entranceOffset: 1,
          entrancePeriod: 2,
          westBays: 1,
          eastBays: 2,
          streetUse: "retail",
          upperUse: "office",
          ...(civic
            ? { podiumFloors: 1, forecourt: 3, yard: 1, screenFirst: 1, screenWidth: 2 }
            : { wingDepth: 4, endBays: 4, wingFloors: 2 }),
        },
      });
      if (!asset) throw Error(JSON.stringify(issue));
      const item: Instance = { ...asset, id: "row", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
      const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
      const at = (x: number, inward: number) => ({ x: 64 + x, z: 64 + 5.72 - inward });
      const walk = route(ground, at);
      const from = standAt(ground, { ...at(3.2, civic ? -4 : -1), y: 0.5, yaw: Math.PI });
      if (!from) throw Error("Missing raised porch");
      let pos = walk(from, 3.2, 0.92);
      pos = walk(pos, 9.12, 0.92);
      expect(pos.y).toBeCloseTo(0.5);
      pos = walk(pos, 3.2, 0.92);
      pos = walk(pos, -0.8, 0.92);
      pos = walk(pos, -0.8, 5.88);
      pos = walk(pos, 0.8, 5.88);
      pos = walk(pos, 0.8, 0.92);
      expect(pos.y).toBeCloseTo(4.7);
      pos = walk(pos, 2.24, 0.92);
      expect(walk(pos, 2.24, 6).y).toBeCloseTo(4.7);
      ground.dispose();
    }
  },
  30000,
);

it.each([
  ["east", 0],
  ["front", 1],
  ["yard", 2],
] as const)(
  "walks from the %s izba porch to the outshot, upper floor and balcony at tier %s",
  async (entrance, lod) => {
    const tiny = entrance === "yard",
      width = tiny ? 4.8 : 7,
      depth = tiny ? 5 : 9,
      rise = tiny ? 3.8 : 2.85;
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "pine",
      classId: "house",
      providerId: "russia.izba",
      seed: 729,
      lod,
      context: { region: "russia", era: "modern" },
      params: {
        width,
        depth,
        storeyHeight: rise,
        interior: true,
        wing: 1.6,
        wingOffset: 0.5,
        entrance,
        floors: 2,
        plinth: 0.52,
        balcony: 0.48,
        front: 3,
        rear: 3,
        returns: 3,
        doorPosition: 0.5,
        doorWidth: 0.76,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "pine", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const half = depth / 2 - 0.24,
      x = width / 2 - 0.72;
    const at = (u: number, inward: number) => ({ x: 64 + u, z: 64 + half - inward });
    const walk = route(ground, at);
    const from = standAt(ground, {
      ...(entrance === "east" ? at(width / 2 + 0.83, half) : at(0, tiny ? depth + 0.5 : -1)),
      y: 0.52,
      yaw: 0,
    });
    if (!from) throw Error("Missing izba porch");
    let pos = from;
    if (entrance === "east") {
      pos = walk(pos, x, half);
      pos = walk(pos, x, 0.43);
    } else if (tiny) {
      pos = walk(pos, 0, 2 * half - 0.39);
      pos = walk(pos, -x, 2 * half - 0.39);
    } else pos = walk(pos, 0, 0.43);
    pos = walk(pos, -x, tiny ? 2 * half - 0.39 : 0.43);
    pos = walk(pos, -x, half);
    pos = walk(pos, -width / 2 - 0.72, half);
    expect(pos.y).toBeCloseTo(0.52);
    pos = walk(pos, -x, half);
    pos = walk(pos, -x, 0.43);
    pos = walk(pos, -0.515, 0.43);
    const turn = tiny ? 3.22 : 4.04;
    pos = walk(pos, -0.515, turn);
    pos = walk(pos, 0.515, turn);
    pos = walk(pos, 0.515, 0.43);
    expect(pos.y).toBeCloseTo(0.52 + rise);
    pos = walk(pos, 0, 0.43);
    expect(walk(pos, 0, -0.8).y).toBeCloseTo(0.52 + rise);
    ground.dispose();
  },
  20000,
);

it.each([0, 1, 2] as const)(
  "opens a passage between neighbouring garage cells only after the party wall breaks at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "row",
      classId: "garage-row",
      providerId: "russia.garages",
      seed: 541,
      lod,
      context: { region: "russia", era: "modern" },
      params: {
        interior: true,
        bays: 2,
        depth: 5,
        width: 2.9,
        seam: 0,
        gauge: 0.25,
        height: 2.15,
        slab: 0.18,
        pull: 0.55,
        clearWidth: 2.1,
        shell: "brick",
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "row", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, z: number) => ({ x: 64 + x, z: 64 + z });
    // The approach is on the parcel, outside the garage foundation.
    const street: DriveGround = {
      nearby: ground.nearby.bind(ground),
      sample: (x, z, y) =>
        ground.sample(x, z, y) ?? { x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "terrain" },
    };
    const walk = route(street, at);
    const from = standAt(street, { ...at(-1.45, 4), y: 0, yaw: Math.PI });
    if (!from) throw Error("Closed garage");
    const pos = walk(from, -1.45, 0);
    expect(standAt(ground, { ...at(0, 0), y: 0.18, yaw: 0 })).toBeUndefined();
    expect(() => walk(pos, 1.45, 0)).toThrow();
    const cut = breachBuilding(item.meshes, { point: [0, 1.15, 0], radius: 1.88 });
    expect(cut.changed).toBeGreaterThan(0);
    ground.replace({ center: { x: 0, z: 0 }, radius: 0, instances: [remnant(item, cut.meshes)] });
    expect(walk(pos, 1.45, 0).y).toBeCloseTo(0.18);
    ground.dispose();
  },
  20000,
);

it.each([0, 1, 2] as const)(
  "walks through a west tower and gallery across the nave to the side chapel at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "church",
      classId: "church",
      providerId: "russia.church",
      lod,
      seed: 330,
      context: { region: "russia", era: "modern" },
      params: {
        interior: true,
        width: 12,
        depth: 14,
        height: 9,
        plinth: 0.6,
        sideBays: 3,
        bays: 1,
        towerWidth: 3,
        towerGap: 3,
        gallery: 1,
        apseSpan: 0.6,
        apsePairs: 0,
        apseRun: 1,
        wingSide: "right",
        wingScale: 0.5,
        linkLength: 6,
        linkWidth: 3,
        wingShift: 0,
        doorWidth: 1.1,
        doorHeight: 2,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "church", yaw: 0, at: { x: 64, y: 0, z: 64 } };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, z: number) => ({ x: 64 + x, z: 64 + z });
    const walk = route(ground, at);
    const from = standAt(ground, { ...at(0, 14), y: 0.6, yaw: Math.PI });
    if (!from) throw Error("Tower porch is blocked");
    let pos = walk(from, 0, 9);
    pos = walk(pos, 0, 4);
    pos = walk(pos, 0, 0);
    pos = walk(pos, 0, -5);
    pos = walk(pos, 0, -9.6);
    expect(pos.y).toBeCloseTo(0.6);
    pos = walk(pos, 0, -5);
    pos = walk(pos, 0, 0);
    pos = walk(pos, 5, 0);
    pos = walk(pos, 10, 0);
    pos = walk(pos, 15, 0);
    expect(walk(pos, 15, 4).y).toBeCloseTo(0.6);
    ground.dispose();
  },
  30000,
);

it.each([0, 1, 2] as const)(
  "crosses a glazed arcade, reaches the second storey and ascends the taller wing at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const request = {
      id: "arcade",
      classId: "commercial",
      providerId: "russia.shopping-centre",
      seed: 729,
      lod,
      context: { era: "modern", region: "russia" },
      params: {
        depth: 14,
        span: 12,
        bay: 6,
        leftBays: 1,
        rightBays: 1,
        levels: 2,
        base: 4.8,
        storey: 4.4,
        eastRecess: 10,
        rightStep: 1,
        projection: 1,
        bow: 2,
        plinth: 0.48,
        podium: 0,
        interior: true,
      },
    } as const;
    expect((await resolve({ ...request, maxWidth: 7 })).issue?.code).toBe("conflict");
    const { asset, issue } = await resolve(request);
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: request.id, at: { x: 51, y: 4, z: 50 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, z: number) => ({ x: 51 + x, z: 50 + z });
    const walk = route(ground, at);
    const from = standAt(ground, { ...at(0, 10.31), y: 4.48, yaw: Math.PI });
    if (!from) throw Error("No retail apron");
    let pose = walk(from, 0, 4);
    pose = walk(pose, 0, -2);
    pose = walk(pose, 0, -6.47);
    const ascend = (u: number, z: number, turn: number) => {
      pose = walk(pose, u - 0.65, z);
      pose = walk(pose, u - 0.65, turn);
      pose = walk(pose, u + 0.65, turn);
      pose = walk(pose, u + 0.65, z);
    };
    ascend(-2.72, -6.47, -0.28);
    expect(pose.y).toBeCloseTo(9.28);
    pose = walk(pose, 4, -6.47);
    ascend(9 - 1.67, -6.47, -1.86);
    expect(pose.y).toBeCloseTo(13.68);
    // Fire across the concourse into a real pane, well away from its door.
    // The swept projectile and the pedestrian must agree on the same opening.
    const aisle = standAt(ground, { ...at(0, -3.2), y: 4.48, yaw: Math.PI / 2 });
    if (!aisle) throw Error("No retail aisle");
    expect(() => walk(aisle, 4, -3.2)).toThrow(/blocked/);
    const hit = flyRocket(
      ground,
      { point: [aisle.x, aisle.y + 1.36, aisle.z], velocity: [96, 0, 0], life: 1 },
      0.05,
    );
    if (!hit) throw Error("Missing tenant glazing");
    expect(hit.building).toBe(item.id);
    const point = localImpact(item, hit.point);
    expect(point[0]).toBeCloseTo(2.4375, 3);
    const cut = breachBuilding(item.meshes, { point, radius: 1.75 });
    expect(cut.panes).toBeGreaterThan(0);
    ground.replace({ center: { x: 0, z: 0 }, radius: 0, instances: [remnant(item, cut.meshes)] });
    expect(walk(aisle, 4, -3.2).y).toBeCloseTo(4.48);
    ground.dispose();
  },
  30000,
);

it.each([0, 1, 2] as const)(
  "enters a theatre, walks on stage, climbs the circle and visits a dressing room at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "drama",
      providerId: "russia.theatre",
      classId: "commercial",
      seed: 982,
      lod,
      context: { era: "modern", region: "russia" },
      params: {
        interior: true,
        width: 24,
        depth: 21,
        height: 13,
        wing: 5,
        setback: 3,
        plinth: 0.8,
        porch: 4,
        axes: 6,
        doors: 3,
        baseHeight: 4,
        storeys: 2,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "drama", at: { x: 52, y: 5, z: 65 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, t: number) => ({ x: 52 + x, z: 65 - t });
    const walk = route(ground, at);
    const from = standAt(ground, { ...at(0, -4.88), yaw: Math.PI, y: 5.8 });
    if (!from) throw Error("No portico");
    let pose = walk(from, 0, 1);
    for (const t of [7.6, 14, 18]) pose = walk(pose, 0, t);
    expect(pose.y).toBeCloseTo(6.52);
    for (const t of [14, 7.6, 1]) pose = walk(pose, 0, t);
    const axis = -7.592;
    pose = walk(pose, -5, 1);
    pose = walk(pose, axis - 0.63, 1);
    pose = walk(pose, axis - 0.63, 5.51);
    pose = walk(pose, axis + 0.63, 5.51);
    pose = walk(pose, axis + 0.63, 1);
    expect(pose.y).toBeCloseTo(9.8);
    pose = walk(pose, -10.65, 1);
    pose = walk(pose, -10.65, 6);
    pose = walk(pose, -10.65, 12);
    expect(walk(pose, -14, 12).y).toBeCloseTo(9.8);
    // The fluted shaft, closed core and both caps must disappear as one
    // stack without changing the next shaft across the public entrance.
    const shaft = item.meshes
      .flatMap((m) => (m.surfaces ?? []).map((r) => ({ m, r })))
      .find(({ r }) => r.part === "axis2.c0.shaft");
    if (!shaft) throw Error("No measured column");
    const { m, r } = shaft;
    expect(cladPost(m, r.firstIndex, r.indexCount)).toBeDefined();
    expect(cladPost(m, r.firstIndex, r.indexCount - 1)).toBeUndefined();
    expect(cladPost(m, m.indices.length - 3, r.indexCount)).toBeUndefined();
    expect(cladPost(m, r.firstIndex, 39)).toBeUndefined();
    const centre = -(24 * 0.96 * (1 - 0.65 / 6)) / 10;
    const fire = (x: number) =>
      flyRocket(ground, { point: [52 + x, 7.1, 71], velocity: [0, 0, -80], life: 1 }, 0.04);
    const contact = fire(centre);
    if (!contact) throw Error("No curved pillar");
    const point = localImpact(item, contact.point);
    expect(point[2]).toBeCloseTo(4 + (0.6 * 1.25 * 0.9) / 2, 4);
    expect(breachBuilding(item.meshes, { point, radius: 0.11 }).span).toBeUndefined();
    const cut = breachBuilding(item.meshes, { point, radius: 2.12 });
    expect(cut.span?.upright).toBe(true);
    expect(cut.debris.some((b) => b.yMax - b.yMin > 6)).toBe(true);
    expect(
      cut.meshes.flatMap((m) => m.surfaces ?? []).some((a) => a.part === "axis2.c0.shaft"),
    ).toBe(false);
    expect(measureBuilding(cut.meshes, true).bytes).toBeGreaterThan(0);
    ground.replace({ center: { x: 0, z: 0 }, radius: 0, instances: [remnant(item, cut.meshes)] });
    const motion = fallingStock(ground);
    motion.admit(item, cut);
    let landed = 0,
      flat = false;
    for (let i = 0; i < 480; i++) landed += motion.step(1 / 120);
    expect(landed).toBe(1);
    motion.present([0, 0], (_i, body) => {
      if (body.h > 6) flat = Math.abs(body.pitch) === Math.PI / 2 && body.y >= 5.8;
    });
    expect(flat).toBe(true);
    expect(fire(centre)).toBeUndefined();
    expect(fire(-centre)?.building).toBe("drama");
    const porch = standAt(ground, { ...at(centre, -4.75), y: 5.8, yaw: Math.PI });
    if (!porch) throw Error("Lost porch");
    expect(walk(porch, centre, -2.8).y).toBeCloseTo(5.8);

    ground.dispose();
  },
  30000,
);

it.each([0, 1, 2] as const)(
  "climbs a narrow three-storey hill house through its arched threshold at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const doorLeft = lod === 1,
      hand = doorLeft ? -1 : 1;
    const { asset, issue } = await resolve({
      id: "hill",
      providerId: "buildings.masonry-town",
      classId: "masonry-house",
      seed: 872,
      lod,
      context: { era: "medieval" },
      params: {
        interior: true,
        width: 5.4,
        depth: 7,
        storeyHeight: 3.35,
        floors: 3,
        foundationDrop: 2.4,
        porch: true,
        doorLeft,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "hill", at: { x: 52, y: 5, z: 65 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, t: number) => ({ x: 52 + hand * x, z: 65 + 2.06 - t });
    const street: DriveGround = {
      nearby: ground.nearby.bind(ground),
      sample: (x, z, y) =>
        ground.sample(x, z, y) ?? { x, y: 5, z, nx: 0, ny: 1, nz: 0, kind: "terrain" },
    };
    const walk = route(street, at);
    const from = standAt(street, { ...at(1.012, -1.32), yaw: Math.PI, y: 5 });
    if (!from) throw Error("No stone threshold");
    let pose = walk(from, 1.012, 0.62);
    for (let f = 1; f <= 2; f++) {
      pose = walk(pose, -1.54, 0.62);
      pose = walk(pose, -1.54, 4.36);
      pose = walk(pose, -0.54, 4.36);
      pose = walk(pose, -0.54, 0.62);
      expect(pose.y).toBeCloseTo(5 + 3.35 * f);
    }
    pose = walk(pose, 1.02, 0.62);
    expect(walk(pose, 1.02, 4.16).y).toBeCloseTo(11.7);
    ground.dispose();
  },
  30000,
);

it.each([0, 1, 2] as const)(
  "walks through the inn to guest rooms and from the lane to the fuel store at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const doorRight = lod !== 1,
      hand = doorRight ? 1 : -1;
    const { asset, issue } = await resolve({
      id: "inn",
      providerId: "buildings.merchant",
      classId: "coaching-inn",
      seed: 872,
      lod,
      context: { era: "medieval" },
      params: {
        interior: true,
        width: 10.4,
        depth: 13,
        laneWidth: 3.7,
        yardDepth: 5.3,
        storeyHeight: 3.65,
        jetty: 0.26,
        floors: 3,
        display: !doorRight,
        doorRight,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "inn", at: { x: 52, y: 5, z: 65 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const street: DriveGround = {
      nearby: ground.nearby.bind(ground),
      sample: (x, z, y) =>
        ground.sample(x, z, y) ?? { x, y: 5, z, nx: 0, ny: 1, nz: 0, kind: "terrain" },
    };
    const at = (x: number, t: number) => ({ x: 52 - 1.85 + hand * x, z: 65 + 4.47 - t });
    const walk = route(street, at);
    const from = standAt(street, { ...at(1.6472, -2.61), yaw: Math.PI, y: 5 });
    if (!from) throw Error("No trade approach");
    let pose = walk(from, 1.6472, 0.62);
    for (let f = 1; f <= 2; f++) {
      pose = walk(pose, -2.1, 0.62);
      pose = walk(pose, -2.1, 4.38);
      pose = walk(pose, -1.1, 4.38);
      pose = walk(pose, -1.1, 0.62);
      expect(pose.y).toBeCloseTo(5 + 3.65 * f);
    }
    pose = walk(pose, -0.1, 0.62);
    pose = walk(pose, -0.1, 3.2);
    expect(walk(pose, 1.96, 3.2).y).toBeCloseTo(12.3);
    const yard = route(street, (x, z) => ({ x: 52 + x, z: 65 + z }));
    const lane = standAt(street, { x: 52 + 3.35, z: 65 + 6.6, y: 5, yaw: Math.PI });
    if (!lane) throw Error("Lost service lane");
    pose = yard(lane, 3.35, 1);
    pose = yard(pose, 3.35, -3.3);
    pose = yard(pose, -3.55, -3.3);
    expect(yard(pose, -3.55, -5.36).y).toBeCloseTo(5.052);
    ground.dispose();
  },
  30000,
);

it("hits the folded curtain itself, shatters its far corner and releases the ray after publication", async () => {
  const { item, ground } = await fixture(0.7, false, 2);
  const source = item.meshes.find((m) => m.surfaces?.some((s) => s.substance === "russia:glass"));
  const range = source?.surfaces?.find((s) => s.substance === "russia:glass");
  if (!source || !range) throw Error("No native glazing");
  const sheet = {
    ...source,
    positions: new Float32Array([-6, 0, 9, 6, 0, 9, 3, 4, 10, -6, 4, 9]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    surfaces: [{ ...range, firstIndex: 0, indexCount: 6 }],
  };
  const placed = { ...item, meshes: [...item.meshes, sheet] };
  const frame = { center: { x: 0, z: 0 }, radius: 0 as const, instances: [placed] };
  ground.replace(frame);
  const s = Math.sin(item.yaw),
    c = Math.cos(item.yaw);
  const fire = (x: number) => {
    const shot = {
      point: [item.at.x + x * c + 11 * s, item.at.y + 3, item.at.z + 11 * c - x * s] as const,
      velocity: [-60 * s, 0, -60 * c] as const,
      life: 1,
    };
    return flyRocket(ground, shot, 0.05);
  };
  expect(fire(5.9)).toBeUndefined();
  const contact = fire(-5.4);
  if (!contact) throw Error("Missed sheet");
  expect(contact.building).toBe(item.id);
  const point = localImpact(item, contact.point);
  expect(point[2]).toBeCloseTo(9 + 0.6 / 9, 5);
  let proxy = false;
  ground.nearby(contact.point[0], contact.point[2], 0.2, (b) => {
    proxy ||= !!b.pane;
  });
  expect(proxy).toBe(false);
  expect(breachBuilding([sheet], { point: [5.9, 3, 9], radius: 0.2 }).changed).toBe(0);
  const cut = breachBuilding(placed.meshes, { point, radius: 0.2 });
  expect(cut.panes).toBe(1);
  expect(cut.changed).toBe(1);
  const next = remnant(placed, cut.meshes);
  const staged = { ...frame, instances: [next] };
  const work = ground.prepareBreach(staged, next);
  while (!work.next().done) {
    /* Keep old sheet until commit. */
  }
  expect(fire(-5.4)).toBeDefined();
  ground.commit(staged);
  expect(fire(-5.4)).toBeUndefined();
  ground.dispose();
});

it.each([0, 1, 2] as const)(
  "climbs through a twisted hotel transfer and shoots its outer curtain at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "twist",
      providerId: "russia.skyscrapers",
      classId: "commercial",
      seed: 982,
      lod,
      context: { era: "modern", region: "russia" },
      params: {
        interior: true,
        use: "hotel",
        width: 22,
        depth: 22,
        height: 45,
        podium: 5,
        projection: 2,
        canopy: 2,
        lobby: 1,
        crown: 4,
        slope: 0,
        tiers: 2,
        floors: 8,
        twist: 45,
        waist: 0,
        taper: 0,
        setback: 0.1,
      },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "twist", at: { x: 52, y: 5, z: 65 }, yaw: 0 };
    const ground = new ResidentGround({ instances: [item], center: { x: 0, z: 0 }, radius: 0 });
    const at = (x: number, t: number) => ({ x: 52 + x, z: 65 - t });
    const walk = route(ground, at);
    const front = 11 * Math.SQRT2 + 2;
    const from = standAt(ground, { ...at(0, -front - 3.52), y: 5.18, yaw: Math.PI });
    if (!from) throw Error("No entry step");
    let pose = walk(from, 0, -front + 1);
    for (const goal of [-11, -6, -3.15]) pose = walk(pose, 0, goal);
    expect(pose.y).toBeCloseTo(5.54, 3);
    // One retail pitch and eight tower floors, including a 10% transfer.
    // Both flights have 12 treads. The common opening is 4.72 m deep.
    for (let f = 0; f < 8; f++) {
      pose = walk(pose, -0.63, -3.15);
      pose = walk(pose, -0.63, 1.71);
      pose = walk(pose, 0.63, 1.71);
      pose = walk(pose, 0.63, -3.15);
      expect(pose.y).toBeCloseTo(10 + 4.5 * f, 3);
    }
    const lintel = item.meshes
      .flatMap((m) => (m.surfaces ?? []).map((r) => ({ m, r })))
      .find(({ r }) => r.part.endsWith("stage1.level3.right0.lintel"));
    if (!lintel) throw Error("No upper hotel room");
    const { m, r } = lintel;
    const coords = Array.from(m.indices.subarray(r.firstIndex, r.firstIndex + 36), (i) =>
      Number(m.positions[i * 3 + 2]),
    );
    const door = -(Math.min(...coords) + Math.max(...coords)) / 2;
    pose = walk(pose, 1.98, -3.15);
    pose = walk(pose, 1.98, door);
    pose = walk(pose, 4.2, door);
    expect(pose.y).toBeCloseTo(41.5, 3);
    const hit = flyRocket(
      ground,
      { point: [52.6, 12.4, 81], velocity: [0, 0, -95], life: 1 },
      0.09,
    );
    if (!hit) throw Error("No rain screen");
    const point = localImpact(item, hit.point);
    expect(point[2]).toBeGreaterThan(10);
    const cut = breachBuilding(item.meshes, { point, radius: 0.38 });
    expect(cut.panes).toBeGreaterThan(0);
    expect(measureBuilding(cut.meshes, true).bytes).toBeLessThan(4 * 1024 * 1024);
    ground.dispose();
  },
  20000,
);

it("refuses a landmark whose geometry alone cannot fit the page", async () => {
  const resolve = createResolver([], { domain: "exterior" });
  const { asset, issue } = await resolve({
    id: "oversize",
    classId: "commercial",
    providerId: "russia.skyscrapers",
    lod: 0,
    context: { era: "modern", region: "russia" },
    seed: 938,
    params: {
      interior: true,
      towers: 2,
      height: 295,
      width: 48,
      depth: 46,
      floors: 74,
      secondaryFloors: 65,
      secondary: 0.87,
      twist: 0,
      use: "residential",
    },
  });
  expect(asset).toBeUndefined();
  expect(issue?.code).toBe("budget");
}, 20000);

it.each([0, 1, 2] as const)(
  "walks from the marquee to the ring, crosses a backstage breach and climbs the bank at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "arena",
      classId: "circus",
      providerId: "buildings.circus",
      lod,
      seed: 1938,
      context: { region: "russia", era: "modern" },
      params: { interior: true, width: 30, depth: 27, doors: 4.8 },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "oval", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
    const frame = { center: { x: 0, z: 0 }, radius: 0 as const, instances: [item] };
    const ground = new ResidentGround(frame);
    const at = (x: number, z: number) => ({ x: 64 + x, z: 64 + z });
    const walk = route(ground, at);
    let pose = standAt(ground, { ...at(0, 15.3), y: 0.24, yaw: Math.PI });
    if (!pose) throw Error("No public threshold");
    for (const z of [10, 4, 0, -6.8]) pose = walk(pose, 0, z);
    pose = walk(pose, -2.55, -6.8);
    pose = walk(pose, -2.55, -9.5);
    expect(standAt(ground, { ...at(0, -9.5), y: 0.24, yaw: 0 })).toBeUndefined();
    const cut = breachBuilding(item.meshes, { point: [0, 1.38, -9.5], radius: 1.04 });
    expect(cut.changed).toBeGreaterThan(0);
    ground.replace({ ...frame, instances: [remnant(item, cut.meshes)] });
    pose = walk(pose, 2.55, -9.5);
    expect(pose.y).toBeCloseTo(0.24, 3);
    const aisle = standAt(ground, { ...at(6.34, 0), y: 0.24, yaw: 0 });
    if (!aisle) throw Error("No side aisle");
    expect(walk(aisle, 11.06, 0).y).toBeCloseTo(0.24 + 7 * 0.172, 3);
    ground.dispose();
  },
  20000,
);

it.each([0, 1, 2] as const)(
  "follows the cathedral porch through the central octagon into the crypt at tier %s",
  async (lod) => {
    const resolve = createResolver([], { domain: "exterior" });
    const { asset, issue } = await resolve({
      id: "cathedral",
      classId: "church",
      providerId: "russia.saint-basil",
      lod,
      seed: 1561,
      context: { region: "russia", era: "modern" },
      params: { interior: true, breadth: 1, spacing: 15, plinth: 4.2, stairs: 0.18 },
    });
    if (!asset) throw Error(JSON.stringify(issue));
    const item: Instance = { ...asset, id: "square", at: { x: 64, y: 0, z: 64 }, yaw: 0 };
    const ground = new ResidentGround({ center: { x: 0, z: 0 }, radius: 0, instances: [item] });
    const at = (x: number, z: number) => ({ x: 64 + x, z: 64 + z });
    const walk = route(ground, at);
    const half = 15 + 5.83 * 0.958,
      gate = half * 0.66;
    const approach = standAt(ground, { ...at(gate + 1.35, half + 9.47), y: 0.175, yaw: Math.PI });
    if (!approach) throw Error("No cathedral stair toe");
    let pose = walk(approach, gate + 1.35, half + 4);
    // Re-centre after the middle pier, before the open portal leaves.
    pose = walk(pose, gate, half + 4);
    pose = walk(pose, gate, half + 1.15);
    pose = walk(pose, gate, half - 1.42);
    expect(pose.y).toBeCloseTo(4.2, 3);
    pose = walk(pose, 6.65, half - 1.42);
    for (const z of [12, 5.9]) pose = walk(pose, 6.65, z);
    pose = walk(pose, 0, 5.9);
    pose = walk(pose, 0, 0);
    pose = walk(pose, -5.46, 0);
    pose = walk(pose, -5.46, 3.18);
    pose = walk(pose, -7.62, 3.18);
    pose = walk(pose, -7.62, -1.56);
    expect(pose.y).toBeCloseTo(2.19, 3);
    pose = walk(pose, -8.88, -1.56);
    pose = walk(pose, -8.88, 3.18);
    expect(pose.y).toBeCloseTo(0.18, 3);
    pose = walk(pose, -3, 3.18);
    expect(walk(pose, 0, 0).y).toBeCloseTo(0.18, 3);
    const tower = -half - 4.43 - 2.5;
    const bell = standAt(ground, { ...at(tower, -half * 0.62 + 5.25), y: 0.84, yaw: Math.PI });
    if (!bell) throw Error("No bell tower landing");
    expect(walk(bell, tower, -half * 0.62).y).toBeCloseTo(0.84, 3);
    ground.dispose();
  },
  25000,
);

it("returns only touched buffers but charges and binds the complete remnant", async () => {
  const { item, ground } = await fixture(0.41, false, 0);
  const src = structuredClone(item.meshes);
  const miss = packBreach(src, breachBuilding(src, { point: [-100, 10, -10], radius: 1 }));
  expect(miss.transfers).toHaveLength(0);
  const same = src[0];
  if (!same) throw Error("No stock on the occupied packet");
  const repeated = [same, same];
  const repeatedReply = packBreach(repeated, { ...miss.output, meshes: repeated });
  expect(repeatedReply.output.meshes).toEqual([0, 1]);
  expect(repeatedReply.transfers).toHaveLength(0);
  const identical = restoreBreach(item.meshes, miss.output);
  expect(identical.delta.meshes.every((m, i) => m === item.meshes[i])).toBe(true);
  const cut = breachBuilding(src, { point: [2.68, 2.1, 5.41 - 4.55], radius: 1.75 });
  const full = measureBuilding(cut.meshes, true);
  const patch = packBreach(src, cut);
  const bytes = (buffers: readonly ArrayBuffer[]) =>
    buffers.reduce((sum, b) => sum + b.byteLength, 0);
  const sent = bytes(patch.transfers),
    all = bytes(full.transfers);
  expect(sent).toBeGreaterThan(0);
  expect(sent).toBeLessThan(all);
  const wire = structuredClone(patch.output, { transfer: patch.transfers });
  expect(patch.transfers.every((b) => b.byteLength === 0)).toBe(true);
  const restored = restoreBreach(item.meshes, wire);
  expect(restored.bytes).toBe(full.bytes);
  expect(restored.delta.meshes.some((m) => item.meshes.includes(m))).toBe(true);
  expect(restored.delta.meshes.some((m) => !item.meshes.includes(m))).toBe(true);
  expect(item.meshes.every((m) => m.positions.byteLength > 0)).toBe(true);
  expect(measureBuilding(restored.delta.meshes, true).bytes).toBe(full.bytes);
  for (const meshes of [[0, 0], [1, 0], [1.5], [src.length], [1, wire.meshes[0], 2]]) {
    expect(() => restoreBreach(item.meshes, { ...wire, meshes })).toThrow();
  }
  expect(() => restoreBreach(item.meshes, { ...wire, changed: 0, panes: 0 })).toThrow();
  console.info("Apartment wall reply buffers", { all, sent });
  ground.dispose();
}, 20000);
