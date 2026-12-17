import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  type Instance,
  type Lod,
  type ProjectedMesh,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { offset } from "../../../asset-packs/generation/urban/metric";

type RGB = readonly [number, number, number];
const l = (c: number) => Math.pow(c, 2.2);
const peak = (a: RGB, b: RGB) => Math.max(...a.map((x, i) => Math.abs(x - b[i]!)));
const chroma = (a: RGB) => a[1] - a[0];
function mapEnding(name: string) {
  const match = russiaWorldExamples.find((e) => e.name.endsWith(name));
  if (!match) throw Error("No authored map: " + name);
  return match.map;
}

/** Simulate the uploaded PBR albedo (encoded texture filtering followed by
 * gamma decode and linear vertex colour), not a screenshot or draw claim. */
function texel(m: ProjectedMesh, u: number, v: number, key: number) {
  const s = m.surfaceMap;
  if (!s) return 1;
  const x = u * s.width - 0.5,
    z = v * s.height - 0.5;
  const i = Math.floor(x),
    j = Math.floor(z);
  const wrap = (t: number, span: number) => ((t % span) + span) % span;
  const byte = (a: number, b: number) => {
    const row = s.repeatV ? wrap(b, s.height) : Math.max(0, Math.min(b, s.height - 1));
    return Number(s.rgba[(row * s.width + wrap(a, s.width)) * 4 + key]) / 255;
  };
  return l(
    byte(i, j) * (1 - (x - i)) * (1 - (z - j)) +
      byte(i + 1, j) * (x - i) * (1 - (z - j)) +
      byte(i, j + 1) * (1 - (x - i)) * (z - j) +
      byte(i + 1, j + 1) * (x - i) * (z - j),
  );
}
const rgb = (
  m: ProjectedMesh,
  interp: (a: ArrayLike<number>, w: number, i: number) => number,
): RGB => {
  const uv = m.surfaceMap?.uv;
  return [0, 1, 2].map(
    (c) =>
      l(m.color[c]!) *
      (m.colors ? interp(m.colors, 4, c) : 1) *
      (uv ? texel(m, interp(uv, 2, 0), interp(uv, 2, 1), c) : 1),
  ) as unknown as RGB;
};

/** Read the actual projected surface, including its non-rectangular edges,
 * rather than deriving a synthetic slope or using the same soil function. */
function at(m: ProjectedMesh, x: number, z: number) {
  const p = m.positions;
  for (let k = 0; k < m.indices.length; k += 3) {
    const a = m.indices[k]!,
      b = m.indices[k + 1]!,
      c = m.indices[k + 2]!;
    const ax = p[3 * a]!,
      az = p[3 * a + 2]!;
    const bx = p[3 * b]! - ax,
      bz = p[3 * b + 2]! - az;
    const cx = p[3 * c]! - ax,
      cz = p[3 * c + 2]! - az;
    const d = bz * cx - bx * cz;
    if (d <= 1e-8) continue;
    const v = ((z - az) * cx - (x - ax) * cz) / d,
      w = ((x - ax) * bz - (z - az) * bx) / d;
    if (Math.min(v, w, 1 - v - w) < -1e-6) continue;
    const read = (stream: ArrayLike<number>, n: number, j: number) =>
      stream[n * a + j]! * (1 - v - w) + stream[n * b + j]! * v + stream[n * c + j]! * w;
    return { y: read(p, 3, 1), rgb: rgb(m, read) };
  }
  return undefined;
}
function terrainRGB(land: Instance, x: number, z: number) {
  return at(land.meshes[0]!, x - land.at.x, z - land.at.z)?.rgb;
}
function equalSupport(a: ProjectedMesh, b: ProjectedMesh) {
  for (const key of [
    "positions",
    "normals",
    "indices",
    "surfaces",
    "roughness",
    "metallic",
    "material",
  ] as const)
    expect(a[key]).toEqual(b[key]);
}
async function rawPaving(item: Instance, seed: number, lod: Lod) {
  const source = await pavingProvider.build({
    id: item.id,
    seed,
    lod,
    classId: item.classId,
    ...(item.params && { params: item.params }),
    ...(item.context && { context: item.context }),
  });
  if (!source.asset) throw Error("No native control stock for " + item.id);
  return source.asset.meshes;
}

it("feathers only the outside of an unserved native station lawn, retaining its original contacts and central cover", async () => {
  const map = mapEnding("Seeded panel estates");
  const engine = openVectorGeneration(map),
    page = { x: 0, z: 0 };
  const host = JSON.stringify(["streets", "~auto:0:0:region", "parcel", 0, 0, "s", 1]);
  for (const lod of [0, 1, 2] as const) {
    const result = await engine.page({ page, lod });
    expect(result.issues).toEqual([]);
    const built = result.instances.find((x) => x.id === host + ":lawn:rear");
    const terrain = result.instances.find((x) => x.classId === "terrain");
    expect(result.instances.find((i) => i.id === host)?.classId).toBe("filling-station");
    expect(result.instances.find((i) => i.id === host + ":paving")?.params?.layout).not.toBe(
      "fuel-crossing",
    );
    expect(
      result.instances.some(
        (i) => i.id.startsWith(host) && i.providerId === "generation:station-garden",
      ),
    ).toBe(false);
    if (!built || !terrain) throw Error("Missing actual lawn/soil");
    const newMesh = built.meshes[0]!,
      old = (await rawPaving(built, map.seed, lod))[0]!;
    equalSupport(newMesh, old);
    expect(newMesh.surfaceMap?.rgba.byteLength).toBeLessThanOrEqual(
      lod === 0 ? 65536 : lod === 1 ? 16384 : 4096,
    );
    const stamp = { page, lod, epoch: 1, revision: 1 };
    expect(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(
      LIMITS.pageBytes,
    );
    const grid = new SurfaceGrid(result.bounds);
    for (const i of [terrain, built]) for (const m of i.meshes) Array.from(grid.add(i, m));
    const w = Number(built.params?.width),
      d = Number(built.params?.depth);
    let edges = 0,
      oldDelta = 0,
      edgeDelta = 0,
      insideCount = 0,
      insideDelta = 0;
    for (let t = -0.46; t < 0.47; t += 0.071) {
      const px = t * w,
        pz = -d / 2 + 0.025;
      const a = at(newMesh, px, pz),
        b = at(old, px, pz),
        world = offset(built.at, built.yaw, px, pz);
      const target = terrainRGB(terrain, world.x, world.z);
      if (!a || !b || !target) continue;
      oldDelta += Math.abs(chroma(b.rgb) - chroma(target));
      edgeDelta += Math.abs(chroma(a.rgb) - chroma(target));
      expect(a.y).toBe(b.y);
      expect(grid.sample(world.x, world.z)?.y).toBeCloseTo(a.y + built.at.y, 5);
      edges++;
      for (const depth of [0, d / 2 - 0.18]) {
        const c = at(newMesh, px * 0.82, depth),
          f = at(old, px * 0.82, depth);
        if (!c || !f) continue;
        insideCount++;
        insideDelta += peak(c.rgb, f.rgb);
      }
    }
    console.info("Turf station edge", {
      lod,
      edges,
      old: oldDelta / edges,
      next: edgeDelta / edges,
      centre: insideDelta / insideCount,
    });
    expect(edges).toBeGreaterThan(8);
    expect(insideCount).toBeGreaterThan(15);
    expect(edgeDelta).toBeLessThan(oldDelta * 0.34);
    expect(insideDelta / insideCount).toBeLessThan(lod === 2 ? 0.006 : 0.023);
  }
}, 30000);

it("ties the riverfront heel to native soil without changing the through path or its raised turf", async () => {
  const map = mapEnding("River town");
  const engine = openVectorGeneration(map),
    page = { x: 2, z: 0 };
  for (const lod of [0, 1, 2] as const) {
    const result = await engine.page({ page, lod });
    expect(result.issues).toEqual([]);
    const terrain = result.instances.find((i) => i.classId === "terrain");
    if (!terrain) throw Error("Missing indexed native terrain");
    let heels = 0,
      oldDelta = 0,
      edgeDelta = 0,
      interior = 0,
      walks = 0;
    for (const run of result.instances.filter(
      (i) => i.params?.layout === "promenade" && i.params.rise === 0.04,
    )) {
      const raw = await rawPaving(run, map.seed, lod);
      const walk = run.meshes.find((m) => m.part === "avenue-walk"),
        baseWalk = raw.find((m) => m.part === "avenue-walk");
      expect(walk).toEqual(baseWalk);
      walks++;
      const turf = run.meshes.find((m) => m.part === "avenue-lawn"),
        base = raw.find((m) => m.part === "avenue-lawn");
      if (!turf || !base) throw Error("Missing measured heel");
      equalSupport(turf, base);
      expect(turf.surfaceMap).toEqual(base.surfaceMap);
      for (let j = 0; j < turf.positions.length / 3; j++) {
        const a = rgb(turf, (p, n, i) => Number(p[j * n + i])),
          b = rgb(base, (p, n, i) => Number(p[j * n + i]));
        if (turf.positions[3 * j + 1]! > 0.0399) {
          expect(peak(a, b)).toBeLessThan(1e-6);
          interior++;
          continue;
        }
        const { x, z } = offset(
          run.at,
          run.yaw,
          turf.positions[3 * j]!,
          turf.positions[3 * j + 2]!,
        );
        const target = terrainRGB(terrain, x, z);
        if (!target) continue;
        heels++;
        oldDelta += Math.abs(chroma(b) - chroma(target));
        edgeDelta += Math.abs(chroma(a) - chroma(target));
      }
    }
    console.info("River turf heel", {
      lod,
      heels,
      old: oldDelta / heels,
      next: edgeDelta / heels,
      interior,
      walks,
    });
    expect(walks).toBeGreaterThan(3);
    expect(heels).toBeGreaterThan(30);
    expect(interior).toBeGreaterThan(45);
    expect(edgeDelta).toBeLessThan(oldDelta * 0.55);
  }
}, 30000);
