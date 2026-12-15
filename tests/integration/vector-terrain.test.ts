import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Feature, VectorMap, XZ } from "@scenurgy/generation-pack/authoring";
import { openVectorGeneration, owner, pageBounds } from "@scenurgy/generation-pack";
import {
  buildTerrain,
  caveReservations,
  surfaceFor,
  surfaceMeshes,
} from "@scenurgy/generation-pack/terrain";

const map = (...features: Feature[]): VectorMap => ({
  version: 1,
  seed: 51772,
  mode: "exterior",
  features,
});
const sample = (input: VectorMap, x: number, z: number) =>
  surfaceMeshes(pageBounds({ x, z }), surfaceFor(input), () => false);
function mesh(instances: Readonly<ReturnType<typeof sample>>, classId: string) {
  const result = instances.find((i) => i.classId === classId)?.meshes[0];
  if (!result) throw Error("Missing " + classId);
  return result;
}

/** Independent renderer-space barycentric probes. In particular this does
 * not read the terrain field's diagonal, plant or water declarations. */
function hits(g: GalleryMesh, p: XZ) {
  const out: number[] = [];
  const { indices: ix, positions: v } = g;
  for (let j = 0; j < ix.length; j += 3) {
    const a = 3 * Number(ix[j]),
      b = 3 * Number(ix[j + 1]),
      c = 3 * Number(ix[j + 2]);
    const x = Number(v[a]),
      z = Number(v[a + 2]);
    const ux = Number(v[b]) - x,
      uz = Number(v[b + 2]) - z,
      vx = Number(v[c]) - x,
      vz = Number(v[c + 2]) - z;
    const d = ux * vz - uz * vx;
    if (Math.abs(d) < 1e-12) continue;
    const u = ((p.x - x) * vz - (p.z - z) * vx) / d,
      w = ((p.z - z) * ux - (p.x - x) * uz) / d;
    if (u >= -1e-7 && w >= -1e-7 && u + w <= 1 + 1e-7)
      out.push((1 - u - w) * Number(v[a + 1]) + u * Number(v[b + 1]) + w * Number(v[c + 1]));
  }
  return out;
}

function seam(g: GalleryMesh, x: number) {
  const points: number[][] = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    if (g.positions[i] === x)
      points.push([
        Number(g.positions[i + 2]),
        Number(g.positions[i + 1]),
        ...(g.normals?.slice(i, i + 3) ?? []),
        ...(g.colors?.slice((i / 3) * 4, (i / 3) * 4 + 4) ?? []),
      ]);
  }
  return points.sort((a, b) => Number(a[0]) - Number(b[0]));
}

const river: Feature = {
  kind: "line",
  role: "river",
  id: "bend",
  width: 13,
  points: [
    { x: -142, z: 8 },
    { x: 8, z: 59 },
    { x: 195, z: 13 },
  ],
};
const region: Feature = {
  kind: "area",
  role: "mountain",
  id: "ridge",
  points: [
    { x: -170, z: -50 },
    { x: 205, z: -50 },
    { x: 205, z: 155 },
    { x: -170, z: 155 },
  ],
};

describe("Vector terrain | actual surface packets", () => {
  it("matches independently built wet/dry borders, normals and pigment across zero", () => {
    const a = sample(map(river, region), -1, 0);
    const b = sample(map(region, river), 0, 0);
    for (const id of ["terrain", "water"]) {
      const left = seam(mesh(a, id), 128),
        right = seam(mesh(b, id), 0);
      expect(left.length).toBeGreaterThan(2);
      expect(left).toEqual(right);
    }
    expect(mesh(sample(map(region, river), -1, 0), "water")).toEqual(mesh(a, "water"));
  });
  it("cuts only wetted triangles with matching queried heights on both diagonals", () => {
    const input = map(river, region, {
      kind: "area",
      id: "pond",
      role: "lake",
      points: [
        { x: 21, z: 72 },
        { x: 89, z: 87 },
        { x: 90, z: 122 },
        { x: 30, z: 91 },
      ],
    });
    const field = surfaceFor(input),
      packet = sample(input, 0, 0);
    const land = mesh(packet, "terrain"),
      water = mesh(packet, "water");
    let dry = 0,
      wet = 0,
      peak = 0;
    for (let i = 0; i < 160; i++) {
      const p = { x: (17.479 * i + 1.7) % 128, z: (9.119 * i + 1.3) % 128 };
      const y = Number(hits(land, p)[0]);
      expect(field.groundAt(p)).toBeCloseTo(y, 5);
      const waterHits = hits(water, p);
      expect(waterHits.length > 0).toBe(y < 0);
      expect(field.wetDistance(p) < 0).toBe(y < 0);
      expect(field.waterAt(p)).toBe(y < 0 ? 0 : undefined);
      peak = Math.max(peak, y);
      if (y < 0) wet++;
      else dry++;
    }
    expect(wet).toBeGreaterThan(9);
    expect(dry).toBeGreaterThan(60);
    expect(peak).toBeGreaterThan(30);
  });
  it("keeps the shared apron out of a river cut and does not flatten remote land", () => {
    const road: Feature = {
      kind: "line",
      id: "track",
      role: "road",
      points: [
        { x: 0, z: -8 },
        { x: 0, z: 129 },
      ],
    };
    const surface = surfaceFor(map(river, road, region));
    expect(surface.groundAt({ x: 0, z: 56 })).toBeLessThan(0);
    expect(surface.groundAt({ x: 3.25, z: 16 })).toBe(5);
    const remote = map();
    const far = sample(remote, -1744, 2082);
    expect(far).toHaveLength(1);
    const g = mesh(far, "terrain");
    expect(g.indices.length).toBe(32 * 32 * 6);
    const heights = g.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1);
    expect(surfaceFor(remote).wetDistance({ x: 0, z: 0 })).toBe(Infinity);
    expect(g.positions.every(Number.isFinite)).toBe(true);
  });
});

async function excavated(input: VectorMap, x: number, z: number, lod: 0 | 1 | 2 = 1) {
  const field = surfaceFor(input);
  return buildTerrain(
    {
      map: input,
      page: { x, z },
      bounds: pageBounds({ x, z }),
      lod,
      resolve: () => Promise.reject(Error("Inactive vegetation should not be resolved")),
      contextAt: () => ({ density: 0 }),
      reservations: caveReservations(input, field),
    },
    field,
  );
}
type Pieces = Awaited<ReturnType<typeof excavated>>["instances"];

/** An exact half-edge test after world-space translation. A hidden face,
 * unmatched T, open rim, or reversed wall makes the weld fail. */
function closedInterior(pieces: Pieces) {
  const pending = new Set<string>();
  for (const i of pieces)
    for (const mesh of i.meshes) {
      const { positions: v, indices: faces } = mesh;
      const points = Array.from({ length: v.length / 3 }, (_, j) => [
        Number(v[3 * j]) + i.at.x,
        Number(v[3 * j + 1]) + i.at.y,
        Number(v[3 * j + 2]) + i.at.z,
      ]);
      for (let j = 0; j < faces.length; j += 3)
        for (let k = 0; k < 3; k++) {
          const a = points[Number(faces[j + k])],
            b = points[Number(faces[j + ((k + 1) % 3)])];
          if (!a || !b) throw Error("Index outside packet");
          if (
            (a[0] === b[0] && Math.abs(Number(a[0])) === 128) ||
            (a[2] === b[2] && (a[2] === 0 || a[2] === 128))
          )
            continue;
          const edge = a.join(",") + "/" + b.join(","),
            reverse = b.join(",") + "/" + a.join(",");
          if (edge === reverse || pending.has(edge))
            throw Error("Degenerate or duplicate direction: " + edge);
          if (!pending.delete(reverse)) pending.add(edge);
        }
    }
  expect([...pending].slice(0, 10)).toEqual([]);
}

function trace(pieces: Pieces, p: XZ) {
  return pieces
    .flatMap((i) =>
      i.meshes.flatMap((g) => hits(g, { x: p.x - i.at.x, z: p.z - i.at.z }).map((y) => y + i.at.y)),
    )
    .sort((a, b) => a - b)
    .filter((height, i, all) => i === 0 || height - Number(all[i - 1]) > 1e-4);
}

describe("Vector terrain | galleries spanning signed owners", () => {
  it("walks the actual dry cut through a skew cross-page vault under intact soil", async () => {
    const at = { x: 15.37, z: 48.683 },
      yaw = -1.18;
    const input = map(region, { kind: "point", role: "cave", id: "decline", at, yaw });
    const field = surfaceFor(input);
    const west = await excavated(input, -1, 0, 2),
      east = await excavated(input, 0, 0, 0);
    expect([...east.issues, ...west.issues]).toEqual([]);
    expect(caveReservations(input, field)).toHaveLength(1);
    const pieces = [...west.instances, ...east.instances];
    expect(pieces.filter((i) => i.classId === "cave")).toHaveLength(2);
    closedInterior(pieces);
    const lip = field.groundAt(at);
    const station = (u: number, v: number) => ({
      x: at.x + u * Math.cos(yaw) + v * Math.sin(yaw),
      z: at.z - u * Math.sin(yaw) + v * Math.cos(yaw),
    });
    // Shear each route into a ray-aligned frame. A vertical-ray-only test
    // misses an infinitely thin wall placed across the direction of travel.
    // A valid second probe must hit the actual terminal wall at station 40.
    const walkRays = (slope: number) =>
      pieces.flatMap((i) =>
        i.meshes.map((g) => {
          const v = g.positions,
            projected = new Float32Array(v.length);
          for (let j = 0; j < v.length; j += 3) {
            const dx = Number(v[j]) + i.at.x - at.x,
              dz = Number(v[j + 2]) + i.at.z - at.z;
            const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
            projected[j] = dx * Math.cos(yaw) - dz * Math.sin(yaw);
            projected[j + 1] = along;
            projected[j + 2] = Number(v[j + 1]) + i.at.y - lip + slope * along;
          }
          return { ...g, positions: projected };
        }),
      );
    const ramp = walkRays(4.7 / 16),
      vault = walkRays(1.1 / 24);
    for (const u of [-0.55, 0, 0.55]) {
      for (const eye of [0.25, 1.9]) {
        const blocked = ramp
          .flatMap((g) => hits(g, { x: u, z: eye }))
          .filter((d) => d > 0 && d < 16);
        expect(blocked).toEqual([]);
        const ahead = vault
          .flatMap((g) => hits(g, { x: u, z: eye - 4.7 + (16 * 1.1) / 24 }))
          .filter((d) => d > 16);
        expect(Math.min(...ahead)).toBeCloseTo(40, 4);
      }
      let last = lip;
      for (let i = 0; i < 159; i++) {
        const d = i / 4 + 0.073;
        const p = station(u, d);
        const levels = trace(pieces, p),
          floor = Number(levels[0]);
        expect(floor).toBeGreaterThan(0);
        expect(field.waterAt(p)).toBeUndefined();
        expect(Math.abs(floor - last)).toBeLessThan(0.08);
        if (d < 14) {
          expect(levels).toHaveLength(1);
          expect(field.groundAt(p)).toBeCloseTo(floor, 4);
        }
        if (d > 16.1) {
          expect(levels).toHaveLength(3);
          expect(Number(levels[1]) - floor).toBeGreaterThan(2.25);
          expect(Number(levels[2]) - Number(levels[1])).toBeGreaterThan(0.7);
          expect(lip - floor).toBeGreaterThan(4.6);
        }
        if (levels.length > 1) expect(Number(levels[1]) - floor).toBeGreaterThan(2.2);
        last = floor;
      }
    }
    expect((await excavated(input, 0, 0, 0)).instances).toEqual(east.instances);
  });
  it("refuses wet or road-obstructed hard portals without cutting a hidden lid", async () => {
    const at = { x: 5, z: 63 },
      yaw = -Math.PI / 2;
    for (const blocker of [river, { ...river, role: "road" as const }]) {
      const input = map(blocker, { kind: "point", role: "cave", id: "portal", at, yaw });
      const result = await excavated(input, 0, 0);
      expect(result.issues).toMatchObject([{ code: "conflict", source: "portal" }]);
      expect(result.issues[0]?.message).toContain(blocker.id);
      expect(caveReservations(input)).toHaveLength(0);
      expect(result.instances.some((i) => i.classId === "cave")).toBe(false);
    }
  });
  it("keeps exact angle and position over held-out translations rather than snapping", () => {
    for (let i = 1; i <= 120; i++) {
      const yaw = 2 * Math.PI * ((i * 0.61803398875) % 1),
        at = { x: Math.sin(i * 16) * 470345, z: Math.cos(i * 27) * 631597 };
      const input = map({ kind: "point", role: "cave", id: "other", at, yaw });
      const field = surfaceFor(input);
      const q = { x: at.x + 8 * Math.sin(yaw), z: at.z + 8 * Math.cos(yaw) };
      expect(field.groundAt(at) - field.groundAt(q)).toBeCloseTo(2.35, 4);
    }
  });
});

describe("Vector terrain | bounded authored searches", () => {
  it("keeps one dry gallery across pages even when the first candidate is blocked 300km away", async () => {
    const cx = 156878.295,
      cz = 275366.214;
    const box = (d: number) => [
      { x: cx - d, z: cz - d },
      { x: cx + d, z: cz - d },
      { x: cx + d, z: cz + d },
      { x: cx - d, z: cz + d },
    ];
    // 25 million possible pages. Only the small indexed neighbourhoods of
    // attempted candidates should be consulted. A local-only search would
    // select the flooded centre again when requested from the dry border.
    const input = {
      ...map(
        { kind: "area", role: "cave", id: "karst", points: box(320000) },
        { kind: "area", role: "lake", id: "basin", points: box(220) },
        { kind: "point", role: "cave", id: "submerged", at: { x: cx, z: cz }, yaw: 0.82 },
      ),
      context: { density: 0 },
    };
    const first = openVectorGeneration(input, { providers: [] });
    const second = openVectorGeneration(
      { ...input, features: [...input.features].reverse() },
      { providers: [] },
    );
    const west = { page: { x: -1, z: 0 }, lod: 0 } as const;
    const east = { page: { x: 0, z: 0 }, lod: 2 } as const;
    const center = { page: owner({ x: cx, z: cz }), lod: 1 } as const;
    const denied = await first.page(center);
    expect(denied.issues).toMatchObject([{ source: "submerged", code: "conflict" }]);
    expect(denied.instances.some((i) => i.classId === "water")).toBe(true);
    expect(denied.instances.some((i) => i.classId === "cave")).toBe(false);
    const a = await first.page(west),
      b = await first.page(east);
    expect([...a.issues, ...b.issues]).toEqual([]);
    const join = [...a.instances, ...b.instances];
    const cuts = join.filter((i) => i.classId === "cave");
    expect(cuts).toHaveLength(2);
    expect(cuts[0]?.source).toBe("karst");
    expect(cuts[0]?.params).toEqual(cuts[1]?.params);
    closedInterior(join);
    expect((await second.page(east)).instances.filter((i) => i.classId === "cave")).toEqual([
      cuts[1],
    ]);
    expect((await second.page(west)).instances.filter((i) => i.classId === "cave")).toEqual([
      cuts[0],
    ]);
  });
});

describe("Vector terrain | native pigment and the physical outcrop", () => {
  it("matches the lifted stone crest to support queries, covers the arch, and transfers independent material bytes", async () => {
    const at = { x: 64, z: 48 };
    const input = {
      ...map({ id: "Mouth", kind: "point", role: "cave", at, yaw: 0 }),
      seed: 817,
      context: { density: 0 },
    };
    const sampler = surfaceFor(input);
    const result = await excavated(input, 0, 0);
    const lip = sampler.groundAt(at);
    for (const offset of [-2.5, 0, 2.4]) {
      const p = { x: at.x + offset, z: at.z + 16.2 };
      const actual = trace(result.instances, p);
      expect(actual).toHaveLength(3);
      expect(Number(actual[2])).toBeGreaterThan(lip + 0.9);
      expect(sampler.groundAt(p)).toBeCloseTo(Number(actual[2]), 4);
    }
    for (const i of result.instances) {
      const g = i.meshes[0];
      const stock = g?.surfaceMap;
      if (!g || !stock) throw Error("Missing grain or rock sheet");
      expect(stock.repeatV).toBe(true);
      expect(stock.grain).toBeGreaterThan(0);
      expect(stock.uv).toHaveLength((g.positions.length / 3) * 2);
      expect(new Set(stock.rgba.slice(0, 8192)).size).toBeGreaterThan(40);
      expect(stock.uv.every((x) => Number.isFinite(x) && Math.abs(x) < 4096)).toBe(true);
      const copy = structuredClone(stock.rgba, { transfer: [stock.rgba.buffer] });
      const follow = (await excavated(input, 0, 0)).instances.find((q) => q.id === i.id)?.meshes[0]
        ?.surfaceMap;
      expect(follow?.rgba.length).toBe(copy.length);
      expect(follow?.rgba.every((v, j) => copy[j] === v)).toBe(true);
    }
  });
  it("continues soil phase, grain, colour and tilted normals across an oblique dry entrance", async () => {
    // A stitched surface can be watertight yet still show a square stamp.
    // Compare the *renderable* streams of each shared corner independently.
    const input = {
      ...map(region, {
        kind: "point",
        id: "gorge",
        role: "cave",
        at: { x: 59.2, z: 52.1 },
        yaw: 0.74,
      }),
      context: { density: 0 },
    };
    const result = await openVectorGeneration(input, { providers: [] }).page({
      page: { x: 0, z: 0 },
      lod: 1,
    });
    expect(result.issues).toEqual([]);
    const ground = mesh(result.instances, "terrain");
    const cave = result.instances.find((i) => i.classId === "cave");
    const bank = cave?.meshes.find((m) => m.material === ground.material);
    if (
      !bank?.surfaceMap ||
      !ground.surfaceMap ||
      !bank.normals ||
      !ground.normals ||
      !bank.colors ||
      !ground.colors
    )
      throw Error("Portal lacks an exterior earth layer");
    expect(cave?.meshes.some((m) => m.material === "cut-stone")).toBe(true);
    expect(bank.surfaceMap.rgba.every((v, i) => v === ground.surfaceMap?.rgba[i])).toBe(true);
    expect(bank.surfaceMap.grain).toBe(ground.surfaceMap.grain);
    const counter = new Map<string, number>();
    const key = (g: GalleryMesh, i: number) => g.positions.slice(i * 3, i * 3 + 3).join(",");
    for (let i = 0; i < ground.positions.length / 3; i++) counter.set(key(ground, i), i);
    const levels = new Set<number>();
    let joined = 0;
    for (let j = 0; j < bank.positions.length / 3; j++) {
      const i = counter.get(key(bank, j));
      if (i === undefined) continue;
      expect(bank.normals.slice(j * 3, j * 3 + 3)).toEqual(ground.normals.slice(i * 3, i * 3 + 3));
      expect(bank.colors.slice(j * 4, j * 4 + 4)).toEqual(ground.colors.slice(i * 4, i * 4 + 4));
      expect(bank.surfaceMap.uv.slice(j * 2, j * 2 + 2)).toEqual(
        ground.surfaceMap.uv.slice(i * 2, i * 2 + 2),
      );
      levels.add(Number(bank.positions[j * 3 + 1]));
      joined++;
    }
    expect(joined).toBeGreaterThanOrEqual(32);
    expect(levels.size).toBeGreaterThan(12);
  });

  it("matches native soil albedo across land, sediment and ice without distant maps", () => {
    const range = pageBounds({ x: 0, z: 0 });
    const colours = new Set<string>();
    // Keep the original mountain sample, but do not assume a 205 m wide
    // foothill exceeds the alpine snow line. A seasonal coat is explicit.
    const winter = { ...map(region), context: { snow: 1 } };
    for (const terrain of [map(), map(river), map(region), winter]) {
      const ground = surfaceFor(terrain);
      const contextAt = terrain === winter ? () => winter.context : undefined;
      const project = (far: boolean) =>
        mesh(
          surfaceMeshes(range, ground, () => false, undefined, contextAt, far),
          "terrain",
        );
      const near = project(false),
        far = project(true);
      const rgb = near.surfaceMap;
      if (!rgb || !near.colors || !far.colors) throw Error("Missing ground albedo");
      // Sediment and alpine pigment come from the actual generated fields,
      // never a still screenshot or a test-only substitute mesh.
      expect(far.surfaceMap).toBeUndefined();
      expect(far.positions).toEqual(near.positions);
      expect(far.colors).toEqual(near.colors);
      for (let i = 0; i < near.colors.length; i += 4) {
        const r = Number(near.colors[i]),
          g = Number(near.colors[i + 1]),
          b = Number(near.colors[i + 2]);
        if (g > r && g > b) colours.add("land");
        const y = Number(near.positions[(i / 4) * 3 + 1]);
        if (0 < y && y < 3.5 && r > g && g > b && r > 0.26) colours.add("bank");
        if (Math.min(r, g, b) > 0.56) colours.add("snow");
      }
      // Raw RGBA8 mip reduction occurs before GAMMAALBEDO. Convert the
      // far base tint to linear once, as the viewer does, then multiply by
      // the same per-location linear colour. Never double-apply gamma.
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let i = c; i < rgb.rgba.length; i += 4) sum += Number(rgb.rgba[i]);
        const average = sum / (rgb.width * rgb.height * 255);
        expect(Number(far.color[c]) ** 2.2).toBeCloseTo(
          (Number(near.color[c]) * average) ** 2.2,
          6,
        );
      }
    }
    expect(colours).toEqual(new Set(["land", "bank", "snow"]));
  });

  it("uses mineral modern hardscape or earthy yards without changing the rated apron", () => {
    const zone = { ...region, kind: "area" as const, role: "city" as const };
    const ground = surfaceFor(map(zone));
    const block = (era: string) =>
      mesh(
        surfaceMeshes(
          pageBounds({ x: 0, z: 0 }),
          ground,
          () => false,
          undefined,
          () => ({ era }),
        ),
        "terrain",
      );
    const modern = block("modern"),
      early = block("medieval");
    expect(modern.positions).toEqual(early.positions);
    const material = (g: GalleryMesh) => Number(g.colors?.[0]) - Number(g.colors?.[2]);
    expect(material(modern)).toBeLessThan(0.06);
    expect(material(early)).toBeGreaterThan(0.1);
  });
});

describe("Vector terrain | accountable small water bodies", () => {
  it("reports a missing pond but keeps the same 2 m footprint when it has a real interior sample", async () => {
    const pond = (id: string, n: number): Feature => ({
      kind: "area",
      role: "lake",
      id,
      points: [
        { x: n, z: n },
        { x: n + 2, z: n },
        { x: n + 2, z: n + 2 },
        { x: n, z: n + 2 },
      ],
    });
    const small = pond("basin", 65),
      shifted = pond("observed", 67);
    const request = (...features: Feature[]) =>
      openVectorGeneration({ ...map(...features), seed: 48325 });
    const job = { page: { x: 0, z: 0 }, lod: 2 } as const;
    const omitted = await request(small).page(job);
    expect(omitted.issues).toMatchObject([{ source: "basin", code: "unsupported" }]);
    const actual = await request(shifted).page(job);
    expect(actual.issues).toEqual([]);
    expect(hits(mesh([...actual.instances], "water"), { x: 68, z: 68 })).toContain(0);
    const both = request(small, shifted);
    expect((await both.page(job)).issues).toMatchObject([{ source: "basin", code: "unsupported" }]);
    expect((await both.page({ page: { x: -1, z: 0 }, lod: 1 })).issues).toEqual([]);
  });
  it("rejects boundary-only contact even where a concave shoreline runs along an interior row", async () => {
    const noWater: Feature = {
      id: "notch",
      kind: "area",
      role: "lake",
      points: [
        { x: 65, z: 65 },
        { x: 83, z: 65 },
        { x: 83, z: 71 },
        { x: 81, z: 71 },
        { x: 81, z: 68 },
        { x: 67, z: 68 },
        { x: 67, z: 71 },
        { x: 65, z: 71 },
      ],
    };
    const result = await excavated(map(noWater), 0, 0);
    expect(result.issues).toMatchObject([{ source: "notch", code: "unsupported" }]);
    expect(result.instances.some((i) => i.classId === "water")).toBe(false);

    const sameBounds: Feature = {
      ...noWater,
      points: noWater.points.map(({ x, z }) => ({ x, z: z === 68 ? 69 : z })),
    };
    const supported = await excavated(map(sameBounds), 0, 0);
    expect(supported.issues).toEqual([]);
    expect(hits(mesh([...supported.instances], "water"), { x: 72, z: 68 })).toContain(0);
  });
  it("retains a narrow oblique lake and reports only pages meeting an unverified sliver", async () => {
    const channel = (offset: number): Feature => ({
      id: "diagonal",
      role: "lake",
      kind: "area",
      points: [
        { x: -16000, z: -16000 + offset - 0.5 },
        { x: 16000, z: 16000 + offset - 0.5 },
        { x: 16000, z: 16000 + offset + 0.5 },
        { x: -16000, z: -16000 + offset + 0.5 },
      ],
    });
    const supported = await excavated(map(channel(0)), 0, 0);
    expect(supported.issues).toEqual([]);
    expect(hits(mesh([...supported.instances], "water"), { x: 64, z: 64 })).toContain(0);
    const unverified = map(channel(2));
    expect((await excavated(unverified, 0, 0)).issues).toMatchObject([
      { code: "budget", source: "diagonal" },
    ]);
    expect((await excavated(unverified, 0, -7)).issues).toEqual([]);
  });
});

describe("Marine contours | actual relief, submerged ground and datum", () => {
  const sea: Feature = {
    kind: "area",
    role: "sea",
    id: "Gulf",
    points: [
      { x: -512, z: -400 },
      { x: 512, z: -400 },
      { x: 512, z: 400 },
      { x: -512, z: 400 },
    ],
  };
  const city: Feature = {
    kind: "area",
    role: "city",
    id: "Barrier",
    points: [
      { x: -212, z: 39 },
      { x: 227, z: 61 },
      { x: 278, z: 276 },
      { x: -192, z: 227 },
    ],
  };

  it("keeps independent river and pond cuts through true islands, not derived districts", () => {
    const pond: Feature = {
      kind: "area",
      role: "lake",
      id: "Basin",
      points: [
        { x: 37, z: 117 },
        { x: 76, z: 117 },
        { x: 76, z: 159 },
        { x: 37, z: 159 },
      ],
    };
    for (const features of [
      [sea, city, pond, river],
      [pond, river, city, sea],
    ]) {
      const field = surfaceFor(map(...features));
      for (const [x, z, wet] of [
        [-76, 120, false],
        [65, 135, true],
        [8, 59, true],
        [0, 34, true],
        [0, 92, false],
      ] as const) {
        expect(field.waterAt({ x, z }) === 0).toBe(wet);
        expect(field.wetDistance({ x, z }) < 0).toBe(wet);
      }
      expect(field.seaDistance({ x: 65, z: 135 })).toBeGreaterThan(50);
    }
    for (const shape of [
      { ...city, id: "~auto:district:west" },
      { ...city, role: "district" as const },
    ])
      expect(surfaceFor(map(sea, shape)).waterAt({ x: 0, z: 96 })).toBe(0);
    expect(surfaceFor(map(sea, { ...city, role: "settlement" })).groundAt({ x: 0, z: 96 })).toBe(5);
  });

  it("matches real water, pigmentation and normal seams across signed pages and LODs", async () => {
    const left = await openVectorGeneration({ ...map(city, sea), context: { density: 0 } }).page({
      page: { x: -1, z: 0 },
      lod: 2,
    });
    const right = await openVectorGeneration({ ...map(sea, city), context: { density: 0 } }).page({
      page: { x: 0, z: 0 },
      lod: 0,
    });
    expect([...left.issues, ...right.issues]).toEqual([]);
    for (const id of ["water", "terrain"]) {
      const west = seam(mesh([...left.instances], id), 128);
      const east = seam(mesh([...right.instances], id), 0);
      expect(west.length).toBeGreaterThan(8);
      expect(west).toEqual(east);
    }
    const water = mesh([...right.instances], "water"),
      bed = mesh([...right.instances], "terrain");
    expect(water.colors?.length).toBe((water.positions.length / 3) * 4);
    expect(hits(water, { x: 17, z: 25 })).toContain(0);
    expect(hits(water, { x: 17, z: 56 })).toEqual([]);
    expect(hits(bed, { x: 17, z: 65 })[0]).toBeLessThan(2);
    expect(hits(bed, { x: 17, z: 86 })[0]).toBe(5);
    expect(hits(bed, { x: 17, z: 25 })[0]).toBeLessThan(-2);
    expect(new Set(water.colors).size).toBeGreaterThan(40);
  });
  it("does not cut a tunnel under a submerged patch but allows one on reclaimed land", () => {
    const cave: Feature = {
      kind: "point",
      role: "cave",
      id: "Portal",
      at: { x: 35, z: 89 },
      yaw: 0,
    };
    expect(surfaceFor(map(sea, cave)).issues[0]?.code).toBe("conflict");
    expect(surfaceFor(map(sea, city, cave)).issues).toEqual([]);
  });

  it("opens the same seaward amenities at all LODs, with a clear swash and uninterrupted signed walk", async () => {
    const world = { ...map(city, sea), context: { warmth: 0.79, density: 0.8, urbanDetail: 1 } };
    const survey = openVectorGeneration(world);
    const at = (x: number, lod: 0 | 1 | 2) => survey.page({ page: { x, z: 0 }, lod });
    const field = surfaceFor(world);
    const west = await at(-1, 2),
      near = await at(0, 0),
      far = await at(0, 2);
    expect([...west.issues, ...near.issues, ...far.issues]).toEqual([]);
    const points = (p: typeof near) =>
      p.instances
        .filter((i) => i.id.startsWith('["shore",'))
        .map(({ id, at, yaw, classId }) => ({ id, at, yaw, classId }));
    const first = points(near);
    expect(first).toEqual(points(far));
    expect(first.filter((i) => i.classId === "beach").length).toBeGreaterThan(3);
    expect(first.filter((i) => i.classId === "tree").length).toBeGreaterThan(2);
    const stock = [...west.instances, ...far.instances].filter((i) => i.classId === "beach");
    const chairs = stock.filter((i) => Number(i.params?.shades) > 0);
    const bands = chairs.map((i) => field.seaDistance(i.at));
    // Multiple bays with a front group, second row and intervening landings:
    // a jittered row parallel to the water does not meet any of these probes.
    expect(Math.max(...bands) - Math.min(...bands)).toBeGreaterThan(5);
    expect(new Set(chairs.map((i) => i.yaw.toFixed(1))).size).toBeGreaterThan(5);
    expect(
      chairs.some((i) =>
        chairs.some((j) => Math.abs(i.at.x - j.at.x) < 3 && Math.abs(i.at.z - j.at.z) > 4),
      ),
    ).toBe(true);
    const desks = stock.filter((i) => i.params?.hire === true || Number(i.params?.boards) > 0);
    expect(desks.length).toBeGreaterThan(0);
    for (const i of desks) expect(field.seaDistance(i.at)).toBeGreaterThan(14);
    const courts = stock.filter((i) => i.params?.net === true);
    expect(courts.length).toBeGreaterThan(0);
    for (const i of courts) expect(field.seaDistance(i.at)).toBeGreaterThan(12);
    expect(
      [...west.instances, ...far.instances].some(
        (i) => i.id.includes(":tuft:") && i.classId === "grass",
      ),
    ).toBe(true);
    const trees = [...west.instances, ...near.instances].filter(
      (i) => i.id.startsWith('["shore",') && i.classId === "tree",
    );
    const fan = trees.filter((i) => i.params?.pinnate === 1);
    const grove = trees.filter((i) => i.params?.pinnate === 0);
    expect(fan.length).toBeGreaterThan(0);
    expect(grove.length).toBeGreaterThan(0);
    expect(fan.length + grove.length).toBe(trees.length);
    for (const i of fan) expect(field.seaDistance(i.at)).toBeLessThan(39.01);
    for (const i of grove) expect(field.seaDistance(i.at)).toBeGreaterThan(38.99);
    for (const { at, yaw, classId } of [...points(west), ...first]) {
      expect(field.waterAt(at)).toBeUndefined();
      const d = field.seaDistance(at);
      expect(d).toBeGreaterThan(classId === "beach" ? 8 : 21);
      expect(d).toBeLessThan(classId === "beach" ? 17 : 66.01);
      expect(
        field.seaDistance({ x: at.x + 4 * Math.sin(yaw), z: at.z + 4 * Math.cos(yaw) }),
      ).toBeLessThan(d + 0.01);
    }
    const edge = (p: typeof near, x: number) => {
      const m = p.instances.find((i) => i.id.startsWith('["shore-walk",'))?.meshes[0];
      if (!m) throw Error("No shore walk");
      const a = new Set<number>();
      for (let k = 0; k < m.positions.length; k += 3)
        if (m.positions[k] === x) a.add(Number(m.positions[k + 2]));
      return [...a].sort((a, b) => a - b);
    };
    const east = edge(near, 0);
    expect(east.length).toBeGreaterThanOrEqual(6);
    expect(east).toEqual(edge(west, 128));
  });
  it("keeps undeveloped or cool shorelines honest and detail zero free of beach stock", async () => {
    for (const context of [{ density: 0 }, { urbanDetail: 0 }, { warmth: 0.2 }, { snow: 1 }]) {
      const { instances } = await openVectorGeneration({ ...map(city, sea), context }).page({
        page: { x: 0, z: 0 },
        lod: 2,
      });
      if ("snow" in context)
        expect(instances.some((i) => i.classId === "grass" && i.id.startsWith('["plant"'))).toBe(
          false,
        );
      const shore = instances.filter((i) => i.id.startsWith('["shore",'));
      expect(shore.some((i) => i.classId === "tree")).toBe(false);
      expect(shore.some((i) => i.classId === "beach")).toBe("warmth" in context);
      expect(instances.some((i) => i.id.startsWith('["shore-walk",'))).toBe(
        !("density" in context),
      );
    }
  });

  it("treats the same shore traced in 5 m strokes as one continuous beach", async () => {
    const first = city.points[0],
      last = city.points[1];
    if (!first || !last) throw Error("Bad coast");
    const points = Array.from({ length: 88 }, (_, i) => ({
      x: first.x + ((last.x - first.x) * i) / 88,
      z: first.z + ((last.z - first.z) * i) / 88,
    }));
    const draw = async (coast: Feature) => {
      const w = { ...map(sea, coast), context: { density: 0.85, warmth: 0.85 } };
      const field = surfaceFor(w);
      // Probe the real signed clipping and station survey independently of
      // building generation. The test above exercises native asset geometry.
      const origin = { x: 0, y: 0, z: 0 },
        page = { x: 0, z: 0 };
      const p = await buildTerrain(
        {
          map: w,
          page,
          bounds: pageBounds(page),
          lod: 2,
          reservations: [],
          contextAt: () => w.context,
          resolve: ({ classId, params }) =>
            Promise.resolve({
              asset: {
                classId,
                providerId: "probe",
                params: params ?? {},
                min: origin,
                max: origin,
                meshes: [],
              },
            }),
        },
        field,
      );
      expect(p.issues).toEqual([]);
      const sites = p.instances
        .filter((i) => i.classId === "beach")
        .map((i) => [i.id, i.at.x, i.at.z, i.at.y.toFixed(3), i.yaw]);
      const access = p.instances.find((i) => i.id.startsWith('["shore-walk",'))?.meshes[0];
      if (!access) throw Error("No dry walk");
      const deep = [];
      for (let k = 0; k < access.positions.length; k += 3) {
        const point = { x: Number(access.positions[k]), z: Number(access.positions[k + 2]) };
        if (field.seaDistance(point) > 31) {
          deep.push(point);
          expect(
            Math.abs(Number(access.positions[k + 1]) - field.groundAt(point) - 0.025),
          ).toBeLessThan(0.003);
        }
      }
      expect(deep.length).toBeGreaterThan(10);
      return sites;
    };
    const canonical = await draw(city);
    expect(canonical.length).toBeGreaterThan(3);
    expect(await draw({ ...city, points: [...points, ...city.points.slice(1)] })).toEqual(
      canonical,
    );
    const hand = await draw({
      ...city,
      points: [
        ...points.map((p, i) => ({ ...p, z: p.z + 0.055 * Math.sin(i * 0.45) })),
        ...city.points.slice(1),
      ],
    });
    expect(hand.length).toBeGreaterThan(3);
  });
});
