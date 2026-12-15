import { expect, it } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  owner,
  LIMITS,
  type VectorMap,
  type Instance,
} from "@scenurgy/generation-pack";
import { ruralBearing, ruralRow } from "@scenurgy/generation-pack/urban";
import { ruralAccess } from "@scenurgy/generation-pack/providers";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
function ruralMap(seed: number): VectorMap {
  return {
    mode: "exterior",
    version: 1,
    seed,
    context: {
      era: "medieval",
      tradition: "rural-croft",
      density: 0.37,
      urbanDetail: 1,
      urbanSpread: 0,
    },
    features: [
      {
        kind: "area",
        role: "settlement",
        id: "hamlet",
        points: [
          { x: -192, z: -132 },
          { x: 256, z: -132 },
          { x: 256, z: 177 },
          { x: -192, z: 177 },
        ],
      },
      {
        kind: "line",
        role: "road",
        id: "lane",
        points: [
          { x: -180, z: 20 },
          { x: 30, z: 60 },
          { x: 92, z: 53 },
          { x: 245, z: 77 },
        ],
        width: 5.5,
      },
    ],
  } as const;
}
const context = { era: "medieval", tradition: "rural-croft", density: 0.37, urbanDetail: 1 };
const lot: Parameters<typeof ruralBearing>[0] = {
  id: "grant",
  source: "hamlet",
  at: { x: 0, z: 0 },
  width: 19,
  depth: 21,
  verge: 2,
  yaw: 0,
  station: 0,
  count: 1,
  corridor: "lane",
  block: 0,
  pavingWidth: 19,
  kerbReach: 0,
  returns: [],
  centerScore: 0.4,
  urbanity: 1,
  density: 0.37,
  context,
  village: true,
  court: false,
  exposed: false,
  roadWidth: 5.5,
  bounds: { min: { x: -9.5, z: -10.5 }, max: { x: 9.5, z: 12.5 } },
};
const dry: Parameters<typeof ruralBearing>[1] = {
  wetDistance: () => Infinity,
  groundAt: (p) => 5 + p.x * 0.002,
  waterAt: () => undefined,
  bearing: () => ({ min: 4.981, max: 5.019 }),
};

it("requires a continuous dry bearing, occupied grant and licensed gate", () => {
  const local = () => context;
  expect(ruralBearing(lot, dry, local)).toBe(true);
  for (const cut of [
    { bearing: () => undefined },
    { bearing: () => ({ min: 4.96, max: 5.04 }) },
    { bearing: () => ({ min: 4.8, max: 4.81 }) },
    { bearing: () => ({ min: NaN, max: 5 }) },
    { wetDistance: () => 2 },
    { seaDistance: () => -1 },
    { waterAt: (p: { z: number }) => (p.z >= 12.5 ? 5.3 : undefined) },
  ])
    expect(ruralBearing(lot, { ...dry, ...cut }, local)).toBe(false);
  expect(
    ruralBearing(lot, dry, (p) =>
      p.z === 12.5 && Math.abs(p.x) < 0.1 ? { ...context, density: 0 } : context,
    ),
  ).toBe(false);
  expect(ruralBearing(lot, dry, (p) => (p.x < 0 ? { ...context, era: "modern" } : context))).toBe(
    false,
  );
  expect(ruralRow({ ...lot, context: { ...context, density: 0 } }, 1)).toEqual([]);
  expect(ruralRow({ ...lot, context: { ...context, tradition: "timber-merchant" } }, 1)).toEqual(
    [],
  );
  const simple = ruralRow({ ...lot, context: { ...context, urbanDetail: 0 } }, 12);
  expect(simple.some((s) => s.options[0]?.classId === "croft")).toBe(true);
  expect(simple.some((s) => s.id.endsWith(":water"))).toBe(false);
});

it("commissioned homes and period-safe water points fit their allotment; no watermill substitute", async () => {
  const resolve = createResolver([], { domain: "exterior" });
  const seen = new Set<string>();
  for (let seed = 1; seed <= 100; seed++) {
    for (const s of ruralRow(lot, seed)) {
      const o = s.options[0];
      if (!o || seen.has(o.classId)) continue;
      const r = await resolve({
        ...o,
        id: s.id,
        seed,
        context,
        lod: 0,
        maxWidth: s.width,
        maxDepth: s.depth,
      });
      if (!r.asset) throw Error(JSON.stringify(r.issue));
      const { min, max } = r.asset;
      expect(Math.max(max.x, -min.x) * 2).toBeLessThanOrEqual(s.width + 0.0002);
      expect(Math.max(max.z, -min.z) * 2).toBeLessThanOrEqual(s.depth + 0.0002);
      expect(Math.abs(s.at.x) + s.width / 2).toBeLessThanOrEqual(lot.width / 2 + 0.0001);
      if (o.classId !== "croft") expect(Math.abs(s.at.x) - s.width / 2).toBeGreaterThan(0.89);
      seen.add(o.classId);
    }
  }
  expect([...seen].sort()).toEqual(["byre", "croft", "draw-well", "longhouse", "stock-trough"]);
  for (const [classId, era] of [
    ["longhouse", "modern"],
    ["watermill", "medieval"],
  ] as const) {
    const r = await resolve({
      id: "refusal",
      seed: 19,
      lod: 0,
      context: { ...context, era },
      classId,
    });
    expect(r.issue?.code).toBe("unsupported");
  }
});

function laneContact(g: Instance, roads: Instance[]) {
  const c = Math.cos(g.yaw),
    s = Math.sin(g.yaw);
  const a = ruralAccess(g.params ?? {});
  if (!a || !("tail" in a)) throw Error(g.id);
  const end = Number(g.params?.depth) / 2;
  expect(end - a.entrance.z).toBeGreaterThan(0.7);
  const x = g.at.x + s * end,
    z = g.at.z + c * end;
  // The whole 1.78 m mouth, not merely its centre, must meet one
  // actual finite road span with the correct normal and standing level.
  const links = roads.filter((r) => {
    const u = Math.sin(r.yaw),
      v = Math.cos(r.yaw);
    if (!Number.isFinite(Number(r.params?.width))) return false;
    if (Math.abs(s * u + c * v) > 0.00001) return false;
    const dx = x - r.at.x,
      dz = z - r.at.z;
    if (Math.abs(Math.abs(dx * v - dz * u) - Number(r.params?.width) / 2) > 0.0001) return false;
    if (g.id.includes('"guild-row"') && !g.id.includes(JSON.stringify(r.id))) return false;
    const side = Math.sign(dx * v - dz * u);
    let min = Infinity,
      max = -Infinity,
      high = -Infinity;
    for (const m of r.meshes)
      for (let j = 0; j < m.positions.length; j += 3) {
        if (Math.abs(Number(m.positions[j]) - (side * Number(r.params?.width)) / 2) > 0.0001)
          continue;
        min = Math.min(min, Number(m.positions[j + 2]));
        max = Math.max(max, Number(m.positions[j + 2]));
        high = Math.max(high, r.at.y + Number(m.positions[j + 1]));
      }
    const t = dx * u + dz * v;
    return min < t - 0.89 && max > t + 0.89 && Math.abs(high - g.at.y - 0.08) < 0.005;
  });
  expect(links.length, g.id).toBe(1);
  return links[0];
}

it("joins both sides of the signed owner seam without losing gates in the far stock", async () => {
  for (const seed of [3301, 7201]) {
    const map = ruralMap(seed),
      gen = openVectorGeneration(map);
    const sky = await skyFor(seed, 15, 0);
    const occupied: Instance[] = [];
    const roads: Instance[] = [];
    const owners = new Set<string>();
    for (const [x, z] of [
      [-1, 0],
      [0, 0],
      [-2, 0],
      [-1, -1],
      [-1, 1],
      [1, 0],
    ] as const) {
      const page = { x, z };
      const result = await gen.page({ page, lod: 0 });
      expect(result.issues).toEqual([]);
      roads.push(...result.instances.filter((i) => i.classId === "road"));
      const stamp = { page, lod: 0 as const, epoch: 1, revision: 1 };
      const packet = structuredClone(readPacket({ stamp, result, sky, elapsedMs: 0 }, stamp));
      prepareChannels(packet);
      expect(packetBytes(packet)).toBeLessThanOrEqual(LIMITS.pageBytes);
      if (z !== 0 || x < -1 || x > 0) continue;
      const active = result.instances.filter((i) => i.classId === "croft");
      for (const g of active) {
        expect(owners.has(g.id)).toBe(false);
        owners.add(g.id);
        expect(owner(g.at)).toEqual(page);
      }
      occupied.push(...active);
      const far = await gen.page({ page, lod: 2 });
      expect(far.issues).toEqual([]);
      const signature = (items: readonly Instance[]) =>
        items
          .filter((i) => ["longhouse", "croft", "byre"].includes(i.classId))
          .map((i) => [i.id, i.at, i.yaw, i.params]);
      expect(signature(far.instances)).toEqual(signature(result.instances));
      const sector = { x: x < 0 ? -2 : 0, z: 0 };
      const horizon = await gen.page({ page: sector, lod: 2, horizon: true });
      expect(horizon.issues).toEqual([]);
      const tile = horizon.instances.find((i) => owner(i.at).x === x && owner(i.at).z === 0);
      const mass = tile?.meshes.find((m) => m.part === "horizon");
      if (!tile || !mass) throw Error("No roof survey");
      for (const item of result.instances) {
        if (item.classId !== "longhouse" && item.classId !== "byre" && item.classId !== "croft")
          continue;
        const section = mass.surfaces?.find((r) => r.part === item.id);
        if (item.classId === "croft") {
          // A roof over the whole holding would seal the service lane.
          expect(section).toBeUndefined();
          continue;
        }
        if (!section) throw Error("No silhouette for " + item.id);
        let peak = -Infinity,
          physical = -Infinity;
        for (const idx of mass.indices.subarray(
          section.firstIndex,
          section.firstIndex + section.indexCount,
        ))
          peak = Math.max(peak, tile.at.y + Number(mass.positions[idx * 3 + 1]));
        for (const mesh of item.meshes)
          for (let j = 1; j < mesh.positions.length; j += 3)
            physical = Math.max(physical, item.at.y + Number(mesh.positions[j]));
        expect(peak).toBeCloseTo(physical, 4);
      }
      const distant = { ...stamp, page: sector, lod: 2 as const, horizon: true as const };
      const farPacket = structuredClone(
        readPacket({ stamp: distant, result: horizon, elapsedMs: 0 }, distant),
      );
      prepareChannels(farPacket);
      expect(packetBytes(farPacket)).toBeLessThanOrEqual(LIMITS.pageBytes);
    }
    expect(occupied.length).toBeGreaterThan(6);
    expect(new Set(occupied.map((i) => i.params?.width)).size).toBeGreaterThan(3);
    const edges = occupied.map((g) => laneContact(g, roads));
    expect(
      edges.some((edge, i) => edge && owner(edge.at).x !== owner(occupied[i]?.at ?? edge.at).x),
    ).toBe(true);
  }
}, 90000);

it("respects a narrow no-build strip behind a signed gate and zero settlement density", async () => {
  const world = ruralMap(3301);
  const page = { x: -1, z: 0 },
    lod = 0;
  const normal = await openVectorGeneration(world).page({ page, lod });
  const grants = normal.instances.filter((i) => i.classId === "croft");
  const plot = grants.find((i) => i.id.includes('"guild-row"') && i.at.x > -83 && i.at.x < -8);
  if (!plot) throw Error("Missing held-out gate");
  const advance = Number(plot.params?.depth) / 2 - 1.3;
  const x = plot.at.x + Math.sin(plot.yaw) * advance,
    z = plot.at.z + Math.cos(plot.yaw) * advance;
  const restricted: VectorMap = {
    ...world,
    features: [
      ...world.features,
      {
        kind: "area",
        role: "context",
        id: "reserve",
        context: { density: 0 },
        points: [
          { x: x - 0.18, z: z - 0.18 },
          { x: x + 0.18, z: z - 0.18 },
          { x: x + 0.18, z: z + 0.18 },
          { x: x - 0.18, z: z + 0.18 },
        ],
      },
    ],
  };
  const veto = await openVectorGeneration(restricted).page({ page, lod });
  expect(veto.issues).toEqual([]);
  expect(veto.instances.some((i) => i.id === plot.id)).toBe(false);
  expect(veto.instances.some((i) => i.classId === "croft")).toBe(true);
  const empty = await openVectorGeneration({ ...world, context: { ...context, density: 0 } }).page({
    page,
    lod,
  });
  expect(empty.issues).toEqual([]);
  expect(
    empty.instances.some(
      (i) => i.classId === "croft" || i.classId === "longhouse" || i.classId === "byre",
    ),
  ).toBe(false);
  expect(empty.instances.some((i) => i.classId === "road")).toBe(true);
}, 30000);
