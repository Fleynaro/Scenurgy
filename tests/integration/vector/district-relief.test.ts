import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  type Area,
  type Context,
  type Instance,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const pt = (x: number, z: number): XZ => ({ x, z });
const corners = (a: number, b: number, c: number, d: number) => [
  pt(a, b),
  pt(c, b),
  pt(c, d),
  pt(a, d),
];
const scope = (
  id: string,
  role: Area["role"],
  points: readonly XZ[],
  context?: Context,
  priority?: number,
): Area => ({
  id,
  kind: "area",
  role,
  points,
  ...(context && { context }),
  ...(priority !== undefined && { priority }),
});
const ground = (
  seed: number,
  features: VectorMap["features"],
  context: Context = { region: "russia", era: "modern", density: 0.4 },
) => ({ version: 1, mode: "exterior", seed, features, context }) satisfies VectorMap;
const parent = scope("Author-town", "city", corners(-373, -345, 372, 335), { density: 0.4 });
const district = (urbanRelief?: number) =>
  scope("Author-district", "district", corners(-266, -252, 266, 260), {
    density: 0.4,
    ...(urbanRelief !== undefined && { urbanRelief }),
  });

function hash(v: unknown) {
  return createHash("sha256")
    .update(
      JSON.stringify(v, (_k, x: unknown) =>
        ArrayBuffer.isView(x)
          ? [
              x.constructor.name,
              createHash("sha256")
                .update(new Uint8Array(x.buffer, x.byteOffset, x.byteLength))
                .digest("hex"),
            ]
          : x,
      ),
    )
    .digest("hex");
}

it("uses explicit District geography while preserving inherited, dense and inferred cases", () => {
  const seed = 61513,
    p = pt(0, 0);
  const linked = ground(seed, [parent, district(0.86)]),
    usual = surfaceFor(ground(seed, [parent, district()]));
  expect(usual.groundAt(p)).toBe(5);
  const field = surfaceFor(linked),
    lift = field.groundAt(p);
  expect(Math.abs(lift - 5)).toBeGreaterThan(0.13);
  expect(
    surfaceFor({ ...linked, context: { ...linked.context, region: "american" } }).groundAt(p),
  ).toBe(lift);
  expect(field.groundAt(pt(-278, 0))).toBe(usual.groundAt(pt(-278, 0)));
  expect(
    surfaceFor({
      ...linked,
      features: [{ ...parent, id: "~auto:surrogate" }, district(0.86)],
    }).groundAt(p),
  ).toBe(5);
  expect(
    surfaceFor({
      ...linked,
      features: [parent, { ...district(0.86), id: "~auto:district" }],
    }).groundAt(p),
  ).toBe(5);
  expect(
    surfaceFor({
      ...linked,
      features: [parent, { ...district(0.86), context: { density: 0.79, urbanRelief: 0.86 } }],
    }).groundAt(p),
  ).toBe(5);
  expect(
    surfaceFor({ ...linked, context: { ...linked.context, era: "medieval" } }).groundAt(p),
  ).toBe(5);
});

it("keeps Context precedence and hard zeros, including managed massif consent", () => {
  const p = pt(0, 0),
    seed = 61513;
  const cap = scope(
    "Context-zero",
    "context",
    corners(-109, -106, 106, 108),
    { urbanRelief: 0 },
    2,
  );
  const flat = surfaceFor(
    ground(seed, [{ ...parent, context: { density: 0.4, urbanRelief: 0.9 } }, district(0)]),
  );
  expect(flat.groundAt(p)).toBe(5);
  const rough = ground(seed, [parent, district(0.86)]);
  expect(surfaceFor({ ...rough, features: [...rough.features, cap] }).groundAt(p)).toBe(5);
  const crossing = scope("Peer-context", "context", corners(-343, -156, 114, 252), {
    density: 0.4,
    urbanRelief: 0,
  });
  const conflicting = [...rough.features, crossing];
  expect(surfaceFor({ ...rough, features: conflicting }).groundAt(p)).toBe(5);
  expect(surfaceFor({ ...rough, features: [...conflicting].reverse() }).groundAt(p)).toBe(5);
  const old = urbanExamples.find((a) => a.name === "Hillside homes")?.map;
  if (!old) throw Error("No authored massif control");
  const at = pt(-208, 216);
  const held = scope(
    "District-no-fill",
    "district",
    corners(-216, 199, -183, 231),
    { urbanRelief: 0 },
    4,
  );
  const shallow = scope(
    "Shallow-grant",
    "context",
    corners(-211, 204, -188, 225),
    { urbanRelief: 1 },
    5,
  );
  const reopens = scope(
    "Interior-grant",
    "context",
    corners(-215, 204, -188, 225),
    { urbanRelief: 1 },
    5,
  );
  const outside = scope(
    "Not-in-town",
    "district",
    corners(-330, 199, -183, 231),
    { urbanRelief: 0 },
    4,
  );
  const hint = (...zones: Area[]) =>
    surfaceFor({ ...old, features: [...old.features, ...zones] }).landscape.inlandHint(at);
  expect(hint()).toBeGreaterThan(1);
  expect(hint(held)).toBe(0);
  expect(hint(held, shallow)).toBe(0);
  expect(hint(held, reopens)).toBeGreaterThan(0.5);
  expect(hint(outside)).toBe(hint());
});

it("keeps the physical bridge, water, bearings and signed ground of a District hill", async () => {
  const seed = 47213;
  const west = scope("Hills-town", "city", corners(-496, -327, 425, 390), { density: 0.4 });
  const feature = scope("Hills-district", "district", corners(-456, 9, -256, 317), {
    density: 0.37,
    urbanRelief: 0.96,
  });
  const river = {
    id: "Authored-flow",
    kind: "line",
    role: "river",
    width: 32,
    points: [pt(-6, -250), pt(7, -92), pt(19, 113)],
  } as const;
  const pond = scope("Native-pond", "lake", corners(132, 42, 225, 129));
  const road = {
    id: "Authored-crossing",
    kind: "line",
    role: "road",
    width: 18,
    points: [pt(-233, -143), pt(238, -138)],
  } as const;
  const literal = ground(seed, [
    west,
    { ...feature, context: { density: 0.37 } },
    river,
    pond,
    road,
  ]);
  const authored = ground(seed, [west, feature, river, pond, road]);
  const old = openVectorGeneration(literal),
    fresh = openVectorGeneration(authored);
  // Keep the planner on the existing relief-aware projection path in both
  // protected comparisons. Only a higher-authority mask withholds the
  // datum here; removing the option altogether tests a different recipe.
  const cap = scope("Reference-flat", "context", feature.points, { urbanRelief: 0 }, 2);
  const reference = openVectorGeneration({ ...authored, features: [...authored.features, cap] });
  let water = 0,
    bridges = 0;
  for (const [x, z, lod] of [
    [-1, -2, 0],
    [0, -2, 1],
    [1, 0, 2],
  ] as const) {
    const page = { x, z },
      b = await reference.page({ page, lod }),
      a = await fresh.page({ page, lod });
    const protectedStock = (items: readonly Instance[]) =>
      items.filter((i) => i.classId === "water" || i.source === road.id || i.classId === "bridge");
    expect(a.issues).toEqual(b.issues);
    expect(hash(protectedStock(a.instances))).toBe(hash(protectedStock(b.instances)));
    water += a.instances.filter((i) => i.classId === "water").length;
    bridges += a.instances.filter((i) => i.classId === "bridge").length;
  }
  expect(water).toBeGreaterThan(1);
  expect(bridges).toBeGreaterThan(0);
  const left = await fresh.page({ page: { x: -4, z: 1 }, lod: 0 }),
    right = await fresh.page({ page: { x: -3, z: 1 }, lod: 2 });
  const oldGround = await old.page({ page: { x: -3, z: 1 }, lod: 2 });
  for (const p of [left, right, oldGround]) expect(p.issues).toEqual([]);
  function read(result: typeof right) {
    const grid = new SurfaceGrid(result.bounds),
      border = new Map<number, number>();
    for (const i of result.instances)
      if (i.classId === "terrain" || i.classId === "house" || i.classId === "public-paving")
        for (const m of i.meshes) {
          const indexing = grid.add(i, m);
          while (!indexing.next().done) {
            // Drain the index builder before checking wheel/terrain samples.
          }
          if (i.classId !== "terrain") continue;
          for (let j = 0; j < m.positions.length; j += 3)
            if (i.at.x + Number(m.positions[j]) === -384) {
              border.set(i.at.z + Number(m.positions[j + 2]), i.at.y + Number(m.positions[j + 1]));
            }
        }
    return { grid, border };
  }
  const a = read(left),
    b = read(right),
    off = read(oldGround);
  expect(a.border.size).toBe(33);
  expect(a.border).toEqual(b.border);
  let changed = 0,
    peak = 0;
  for (let x = -376; x < -273; x += 4)
    for (let z = 132; z < 247; z += 4) {
      const now = b.grid.sample(x, z),
        old = off.grid.sample(x, z);
      if (now?.kind !== "terrain" || old?.kind !== "terrain") continue;
      expect(now.ny).toBeGreaterThan(0.97);
      const dy = Math.abs(now.y - old.y);
      if (dy > 0.05) changed++;
      peak = Math.max(peak, dy);
    }
  expect(changed).toBeGreaterThan(100);
  expect(peak).toBeGreaterThan(0.18);
  // Check real bearing against emitted native terrain. The intended rise
  // is never a license for a floating block after the LOD transition.
  const stock = right.instances.filter((i) => i.classId === "house");
  const head = (i: Instance) => b.grid.sample(i.at.x, i.at.z);
  expect(stock.length).toBeGreaterThan(0);
  expect(
    stock.every((i) => {
      const ground = head(i);
      return ground !== undefined && Math.abs(i.at.y - ground.y) < 0.8;
    }),
  ).toBe(true);
}, 45_000);
