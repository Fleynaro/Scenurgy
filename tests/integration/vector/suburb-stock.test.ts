import { expect, it } from "vitest";
import { GallerySurfaceMapBudget, type GalleryMesh } from "@scenurgy/asset-sdk";
import { pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { buildUrban } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";

/** Inject an arbitrary public stock supplier into genuine frontage projection.
 * The only internal behaviour asserted here is the transfer identity that a
 * worker and the receiving page can both see in the final meshes. */
async function share(meshes: GalleryMesh[]) {
  const map: VectorMap = {
    mode: "exterior",
    version: 1,
    seed: 851,
    context: { era: "modern", density: 0.86, urbanSpread: 1, warmth: 0.8 },
    features: [
      {
        kind: "area",
        role: "city",
        id: "resident",
        points: [
          { x: -384, z: -384 },
          { x: 384, z: -384 },
          { x: 384, z: 384 },
          { x: -384, z: 384 },
        ],
      },
    ],
  };
  const page = { x: -4, z: 0 };
  const { instances } = await buildUrban(
    {
      map,
      page,
      bounds: pageBounds(page),
      lod: 0,
      reservations: [],
      contextAt: () => map.context ?? {},
      resolve: ({ classId }) =>
        Promise.resolve({
          asset: {
            classId,
            providerId: "tiny",
            params: {},
            meshes,
            min: { x: 0, y: 0, z: 0 },
            max: { x: 1, y: 1, z: 1 },
          },
        }),
    },
    surfaceFor(map),
  );
  const house = instances.find((i) => i.classId === "house");
  if (!house) throw Error("Missing frontage");
  return house.meshes;
}

function source(): GalleryMesh {
  return {
    part: "fence",
    material: "stone",
    color: [0.3, 0.35, 0.4],
    positions: new Float32Array(24),
    normals: new Float32Array(24),
    indices: new Uint16Array(36),
    surfaceMap: { width: 8, height: 4, rgba: new Uint8Array(128), uv: new Float32Array(16) },
    surfaces: [
      {
        firstIndex: 0,
        indexCount: 36,
        part: "post",
        slot: "stone" as NonNullable<GalleryMesh["surfaces"]>[number]["slot"],
      },
    ],
  };
}

it("shares only identical static stock, preserving deformed positions and per-part bindings", async () => {
  const a = source(),
    b = source(),
    c = source();
  b.positions[9] = 1;
  if (!a.surfaceMap || !c.normals || !c.surfaceMap || !c.surfaces?.[0])
    throw Error("Missing fixture");
  c.normals[16] = 1;
  c.surfaceMap.rgba[87] = 12;
  const [x, y, z, entry] = await share([
    a,
    b,
    c,
    { ...c, surfaces: [{ ...c.surfaces[0], windowRoom: 7 }] },
  ]);
  expect(y?.positions).toBe(b.positions);
  expect(y?.normals).toBe(x?.normals);
  expect(y?.indices).toBe(x?.indices);
  expect(y?.surfaces?.[0]).toBe(x?.surfaces?.[0]);
  expect(y?.surfaceMap?.rgba).toBe(x?.surfaceMap?.rgba);
  expect(z?.normals).not.toBe(x?.normals);
  expect(z?.surfaceMap?.rgba).not.toBe(x?.surfaceMap?.rgba);
  expect(entry?.surfaces?.[0]?.windowRoom).toBe(7);
  expect((await share([b]))[0]?.indices).not.toBe(x?.indices);
});

it("never interns identical pixels with incompatible layouts", async () => {
  const budget = new GallerySurfaceMapBudget();
  const request = [{}, { width: 4, height: 8 }, { alpha: true }, { repeatV: true as const }].map(
    (patch) => {
      const m = source();
      if (!m.surfaceMap) throw Error("Missing pixels");
      return { ...m, surfaceMap: { ...m.surfaceMap, ...patch } };
    },
  );
  for (const copy of await share(request))
    expect(budget.bytes(copy.surfaceMap, 8)).toBeGreaterThan(0);
});

function panels(count: number) {
  const m = source();
  return {
    ...m,
    positions: new Float32Array(count * 3),
    normals: new Float32Array(count * 3),
    indices: new Uint16Array(count * 6),
    surfaces: (m.surfaces ?? []).map((face) => ({ ...face, indexCount: count * 6 })),
  };
}

it("transfers rigid prefixes without folding signed zeros, other index widths or lights", async () => {
  const long = panels(64),
    short = panels(40),
    changed = panels(52),
    wide = panels(32),
    bulb = panels(36),
    glow = panels(44),
    empty = panels(0);
  changed.normals[90] = -0;
  changed.indices[164] = 1;
  const [x, y, z, w, dark, lit, unused] = await share([
    long,
    short,
    changed,
    { ...wide, indices: new Uint32Array(96) },
    { ...bulb, unlit: true },
    { ...glow, emission: 1 },
    empty,
  ]);
  if (!x?.normals || !y?.normals || !z?.normals || !dark?.normals)
    throw Error("Static native parts are required");
  expect(y.positions).toBe(short.positions);
  expect(y.normals.buffer).toBe(x.normals.buffer);
  expect(y.indices.buffer).toBe(x.indices.buffer);
  expect(x.indices).toBe(long.indices);
  expect(z.normals.buffer).not.toBe(x.normals.buffer);
  expect(z.normals[90]).toBe(-0);
  expect(z.indices[164]).toBe(1);
  expect(w?.indices).toBeInstanceOf(Uint32Array);
  expect(w?.indices.buffer).not.toBe(x.indices.buffer);
  expect(dark.indices.buffer).not.toBe(x.indices.buffer);
  expect(dark.normals.buffer).not.toBe(x.normals.buffer);
  expect(lit?.indices).toBe(glow.indices);
  expect(lit?.normals).toBe(glow.normals);
  expect(unused?.indices).toBe(empty.indices);
  expect(unused?.normals).toBe(empty.normals);
  const copies = structuredClone(
    { x, y },
    { transfer: [x.indices.buffer as ArrayBuffer, x.normals.buffer as ArrayBuffer] },
  );
  expect(y.normals.byteLength).toBe(0);
  expect(y.indices.byteLength).toBe(0);
  expect(copies.y.normals?.buffer).toBe(copies.x.normals?.buffer);
  expect(copies.y.indices.buffer).toBe(copies.x.indices.buffer);
  expect(copies.y.indices).toEqual(new Uint16Array(240));
  expect(copies.y.normals).toEqual(new Float32Array(120));
  expect(copies.x.indices).toHaveLength(384);
  expect(copies.x.normals).toHaveLength(192);
});

it("bounds nested prefixes to this owner and leaves offset views alone", async () => {
  const parent = panels(72),
    middle = panels(56),
    end = panels(40),
    inset = panels(42);
  // Deliberately put the shorter recipients first. Retaining them must not
  // pull in any backing store the assembled page wasn't already sending.
  const normals = new Float32Array(inset.normals.length + 4),
    indices = new Uint16Array(inset.indices.length + 4);
  normals[0] = 8;
  indices[0] = 11;
  inset.normals = normals.subarray(2, -2);
  inset.indices = indices.subarray(2, -2);
  const [a, b, c, d] = await share([end, middle, parent, inset]);
  if (!a?.normals || !b?.normals || !c?.normals || !d?.normals)
    throw Error("Missing source layers");
  expect(d.normals).toBe(inset.normals);
  expect(d.indices).toBe(inset.indices);
  expect(d.normals.byteOffset).toBe(8);
  expect(d.indices.byteOffset).toBe(4);
  const stores = new Set([a, b, c].flatMap((m) => [m.indices.buffer, m.normals?.buffer]));
  expect(stores.size).toBe(2);
  expect(stores.has(parent.indices.buffer)).toBe(true);
  expect(stores.has(parent.normals.buffer)).toBe(true);
  expect(a.indices).toHaveLength(240);
  expect(b.indices).toHaveLength(336);
  expect(c.indices).toHaveLength(432);
  // Sending a private worker copy never detaches a future owner. Without
  // the longest template, the next page's largest store must shrink too.
  const copy = structuredClone([a, b, c]);
  const first = copy[0];
  if (!first) throw Error("Missing transferred part");
  const moved = structuredClone(copy, { transfer: [first.indices.buffer as ArrayBuffer] });
  expect(moved.map((m) => m.indices.length)).toEqual([240, 336, 432]);
  expect(parent.indices.byteLength).toBe(864);
  const [short] = await share([end, middle]);
  expect(short?.indices.buffer).toBe(middle.indices.buffer);
  expect(short?.indices.buffer.byteLength).toBe(672);
  expect(short?.normals?.buffer).toBe(middle.normals.buffer);
});
