import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, pageBounds, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Compare actual native geometry to the uncoloured paving provider. */
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
import { sodBanks } from "../../../asset-packs/generation/urban/terrace";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { bladeRoots, groundOwners, MAX_BLADES } from "../../../apps/client/generation/blade-plan";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { aggregateTint } from "../../../asset-packs/generation/terrain/aggregate";
/* eslint-enable no-restricted-imports */

type RGB = readonly [number, number, number];

// Independent probe: read the REAL terrain vertex stream under a home,
// not the sampler used by the colour solver. Include both mesh diagonals.
function nativeSoil(items: readonly Instance[]) {
  const knots = new Map<string, RGB>();
  for (const i of items) if (i.classId === "terrain") for (const m of i.meshes) {
    if (!m.colors) throw Error("Missing native terrain pigment");
    if (m.surfaceMap) expect(m.groundProfile).toBe("soil");
    for (let j = 0; j < m.positions.length / 3; j++) {
      const x = i.at.x + Number(m.positions[j * 3]);
      const z = i.at.z + Number(m.positions[j * 3 + 2]);
      knots.set(String(x) + "," + String(z),
        [Number(m.colors[4 * j]), Number(m.colors[4 * j + 1]), Number(m.colors[4 * j + 2])]);
    }
  }
  const get = (x: number, z: number) => knots.get(String(x) + "," + String(z));
  return (point: { x: number; z: number }): RGB | undefined => {
    const x = 4 * Math.floor(point.x / 4), z = 4 * Math.floor(point.z / 4);
    const u = (point.x - x) / 4, v = (point.z - z) / 4;
    const a = get(x, z), b = get(x + 4, z), c = get(x, z + 4), d = get(x + 4, z + 4);
    if (!a || !b || !c || !d) return;
    const channel = (k: 0 | 1 | 2) => u + v < 1 ? a[k] * (1 - u - v) + b[k] * u + c[k] * v :
      d[k] * (u + v - 1) + b[k] * (1 - v) + c[k] * (1 - u);
    return [channel(0), channel(1), channel(2)];
  };
}

for (const winter of [false, true]) it("ties real river-town gardens to local soil; winter=" + String(winter), async () => {
  const map = russiaWorldExamples.find(e => e.map.seed === 23041 && !!e.map.context?.winter === winter)?.map;
  if (!map) throw Error("Missing real town");
  const run = openVectorGeneration(map);
  for (const lod of [1, 0, 2] as const) {
    const items: Instance[] = [];
    let bytes = 0;
    for (const z of [-1, 0, 1]) {
      const page = { x: 2, z };
      const result = await run.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const size = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
      expect(size).toBeLessThanOrEqual(LIMITS.pageBytes);
      bytes += size;
      items.push(...result.instances);
    }
    const soil = nativeSoil(items), tint = aggregateTint("soil");
    let count = 0, max = 0, edges = 0, ground = 0, alterations = 0, summer = 0;
    for (const row of items) {
      const p = row.params;
      if (row.classId !== "public-paving" || p?.layout !== "garden-home" || p.landing) continue;
      const w = Number(p.width), d = Number(p.depth);
      const raw = await pavingProvider.build({ id: row.id, seed: map.seed, classId: row.classId, params: p,
        ...(row.context && { context: row.context }), lod });
      if (!raw.asset) throw Error("Missing private paving " + row.id);
      const stock = new Set<Uint8Array>();
      expect(row.meshes.length).toBe(raw.asset.meshes.length);
      for (const [i, m] of row.meshes.entries()) {
        const source = raw.asset.meshes[i];
        if (!source) throw Error("Unexpected new mesh");
        if (m.material !== "garden-soil") {
          expect(m).toEqual(source);
          continue;
        }
        expect(m.indices).toEqual(source.indices);
        expect(m.positions).toEqual(source.positions);
        expect(m.normals).toEqual(source.normals);
        const cover = m.surfaceMap;
        if (lod === 2) {
          expect(cover).toBeUndefined();
          expect(m.groundProfile).toBeUndefined();
          expect(m.colors?.length).toBe(m.positions.length / 3 * 4);
          continue;
        }
        if (!cover) throw Error("Missing lawn paint");
        expect(m.groundProfile).toBe("sod");
        stock.add(cover.rgba);
        const n = cover.width;
        expect(n).toBe(lod === 0 ? 128 : 64);
        for (let j = 0; j < m.positions.length / 3; j++) {
          const u = Number(m.positions[j * 3]), v = Number(m.positions[j * 3 + 2]);
          if (Math.abs(Math.abs(u) - w / 2) > 1e-4 && Math.abs(Math.abs(v) - d / 2) > 1e-4) continue;
          const c = soil(offset(row.at, row.yaw, u, v));
          if (!c) continue;
          const x = Math.round(n * Number(cover.uv[2 * j]) - 0.5);
          const y = Math.round(n * Number(cover.uv[2 * j + 1]) - 0.5);
          for (const k of [0, 1, 2] as const) {
            const actual = Number(cover.rgba[(x + y * n) * 4 + k]);
            const target = 255 * Math.pow(c[k], 1 / 2.2) * tint[k];
            const e = Math.abs(actual - target);
            max = Math.max(max, e);
            ground += e;
            edges++;
          }
        }
        if (m.part !== "lawn0") continue;
        for (let x = 8; x < n - 8; x += 4) for (let y = 8; y < n - 8; y += 4) {
          const local = (a: number) => (a - 2) / (n - 5) - 0.5;
          const c = soil(offset(row.at, row.yaw, local(x) * w, local(y) * d));
          if (!c) continue;
          const red = Number(cover.rgba[4 * (x + y * n)]);
          const green = Number(cover.rgba[4 * (x + y * n) + 1]);
          if (winter) expect(green - red).toBeLessThan(18);
          const chroma = green - red - 255 *
            (Math.pow(c[1], 1 / 2.2) * tint[1] - Math.pow(c[0], 1 / 2.2) * tint[0]);
          if (chroma > 2) summer++;
          alterations++;
        }
      }
      expect(stock.size).toBe(lod === 2 ? 0 : 1);
      count++;
      if (lod === 1) console.log("Yard", row.id, row.at, row.yaw, w, d, p.garden);
    }
    console.log("Margin", JSON.stringify({lod,winter,count,bytes,edges,max,error: ground / edges,summer,alterations}));
    expect(count).toBeGreaterThanOrEqual(2);
    if (lod === 2) continue;
    expect(edges).toBeGreaterThan(128);
    expect(max).toBeLessThan(14);
    expect(ground / edges).toBeLessThan(5);
    if (!winter) expect(summer).toBeGreaterThan(0);
  }
}, 28000);

// The signed five-storey panel across from the paired timber houses, plus
// every other installed entrance bed in its owner cell. Reconstruct exact
// pigment from the independent terrain stream, including the second triangle.
for (const winter of [false, true]) it("ties panel borders to native soil; winter=" + String(winter), async () => {
  const map = russiaWorldExamples.find(e => e.map.seed === 23041 && !!e.map.context?.winter === winter)?.map;
  if (!map) throw Error("Missing river town");
  const run = openVectorGeneration(map);
  for (const lod of [1, 0, 2] as const) {
    const page = { x: 1, z: -1 };
    const result = await run.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    const items = result.instances;
    const soil = nativeSoil(items);
    const plots = items.filter(i => i.classId === "public-paving" && i.params?.layout === "slab-court");
    const address = plots.find(p => Math.abs(p.at.x - 242.0392444) < .001 && Math.abs(p.at.z + 26.1891417) < .001);
    if (!address) throw Error("Expected signed forecourt");
    expect(address.meshes.filter(m => m.material === "garden-soil")).toHaveLength(2);
    const stock = new Set<Uint8Array>();
    let checks = 0, peak = 0, phase = 0;
    for (const pad of plots) for(const m of pad.meshes) {
      if (m.material !== "garden-soil") {
        expect(m.groundProfile).toBeUndefined();
        continue;
      }
      if (!m.colors) throw Error("Missing terrain pigment");
      if (lod === 2) {
        expect(m.color).toEqual(aggregateTint("soil"));
        expect(m.surfaceMap).toBeUndefined();
        expect(m.groundProfile).toBeUndefined();
        continue;
      }
      if (!m.surfaceMap || m.groundProfile !== "sod") throw Error("Missing soil transfer");
      stock.add(m.surfaceMap.rgba);
      for (let n = 0; n < m.positions.length / 3; n++) {
        const p = offset(pad.at, pad.yaw, Number(m.positions[3*n]), Number(m.positions[3*n+2]));
        const actual = soil(p);
        if (!actual) continue;
        for (const k of [0, 1, 2] as const) peak = Math.max(peak, Math.abs(actual[k] - Number(m.colors[4*n+k])));
        if (pad === address) {
          // This panel stands on the authored flat 5 m bank. Ignore the
          // 23 cm support step here: its curb must never shift the map.
          phase = Math.max(phase, Math.abs(Number(m.surfaceMap.uv[2*n]) - (p.x - 128 + .14*5)/4),
            Math.abs(Number(m.surfaceMap.uv[2*n+1]) - (p.z + 128 + .21*5)/4));
          checks++;
        }
      }
    }
    console.log("PanelSoil", JSON.stringify({lod, winter, checks, peak, phase, bytes, courts: plots.length}));
    expect(stock.size).toBe(lod === 2 ? 0 : 1);
    if (lod === 2) continue;
    expect(checks).toBeGreaterThanOrEqual(12);
    expect(peak).toBeLessThan(0.000001);
    expect(phase).toBeLessThan(0.00001);
  }
}, 25000);

// The east edge is outside the dense zone. Its garden homes have a
// landing and a graded drive instead of the river town's flat apron.
function eastSlope(snow: number): VectorMap {
  const loop = (a: number, b: number, c: number, d: number) =>
    [{ x: a, z: b }, { x: c, z: b }, { x: c, z: d }, { x: a, z: d }];
  return {
    seed: 30691, version: 1, mode: "exterior",
    context: {
      region: "russia", era: "modern", urbanDetail: 0.85, warmth: 0.46, urbanSpread: 0.08,
      cost: 0.39, density: 0.42, urbanRelief: 1, ...(snow && { winter: 1, snow }),
    },
    features: [
      { id: "Kama", kind: "area", role: "city", points: loop(-322, -317, 337, 345) },
      { id: "Hill-district", kind: "area", role: "context", points: loop(-272, -275, 291, 294),
        context: { density: 0.73, centrality: 0.44 } },
      { id: "North-road", kind: "line", role: "road", width: 18,
        points: [{ x: -317, z: 41 }, { x: 312, z: 41 }] },
    ],
  };
}

it("distinguishes low turf from a deep retaining cut at a terrain triangle diagonal", () => {
  const bench = { deck: 5, toe: 3, landing: 1, edge: 5, street: 6, width: 12, left: 5, right: 5 };
  const banks = (ridge: number) => sodBanks({
    // +X intersects the valley bottom at z=2, between axis-aligned grid
    // crossings. Its endpoints AND both ramp knots are shallow.
    groundAt: ({ x, z }) => 4.82 - ridge * Math.max(0, 1 - Math.abs(x + z - 8)),
    waterAt: () => undefined, wetDistance: () => Infinity,
  }, { x: 0, z: 0 }, 0, bench, 10);
  expect(banks(0)).toEqual({ left: 1, right: 1, rear: -5, back: 1 });
  expect(banks(0.135).right).toBeCloseTo(0.5);
  expect(banks(1)).toEqual({ left: 1, right: 0, rear: -5, back: 1 });
});

for (const snow of [0, 0.9]) it("continues soil over a surveyed hillside garden; snow=" + String(snow), async () => {
  const run = openVectorGeneration(eastSlope(snow));
  const page = { x: 2, z: 1 };
  for (const lod of [1, 0, 2] as const) {
    const result = await run.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    const plots = result.instances.filter(x => x.providerId === "base.public-paving" &&
      x.params?.layout === "garden-home" && x.params.landing === 2.65);
    const soil = nativeSoil(result.instances);
    const stock = new Set<Uint8Array>();
    const ground = new SurfaceGrid(pageBounds(page));
    for (const t of result.instances) if (t.classId === "terrain")
      for (const m of t.meshes) Array.from(ground.add(t, m));
    let tops = 0, sides = 0, paths = 0, peak = 0, drop = 0, stone = 0, rolled = 0;
    const checked = new Set<string>();
    let min = Infinity, max = -Infinity;
    for (const plot of plots) {
      if (!plot.params) throw Error("Missing garden dimensions");
      const raw = await pavingProvider.build({ id: plot.id, seed: 30691, classId: plot.classId, params: plot.params,
        ...(plot.context && { context: plot.context }), lod });
      if (!raw.asset) throw Error("Missing garden provider");
      const w = Number(plot.params.width), d = Number(plot.params.depth);
      const signed = plot.id.includes('4,-1,"w",0]') || plot.id.includes('4,0,"w",2]');
      for (const [index, m] of plot.meshes.entries()) {
        if (m.material !== "garden-soil") {
          expect(m.groundProfile).toBeUndefined();
          if (m.part.startsWith("path")) paths++;
          continue;
        }
        if (!m.colors || !m.normals) throw Error("Missing survey finish");
        if (m.surfaceMap) stock.add(m.surfaceMap.rgba);
        expect(m.groundProfile).toBe(lod === 2 ? undefined : "sod");
        // Never identify a wall by its *shading* normal after wrapping.
        const source = raw.asset.meshes[index]?.normals;
        if (!source || source.length !== m.positions.length) throw Error("Changed provider topology");
        let low = Infinity, high = -Infinity;
        for (let p = 0; p < m.positions.length; p += 3) {
          const v = p / 3;
          const y = Number(m.positions[p + 1]);
          const normal = Number(source[p + 1]);
          if (Math.abs(normal) < 0.1) {
            low = Math.min(low, y);
            high = Math.max(high, y);
            sides++;
            const x = Number(m.positions[p]), z = Number(m.positions[p + 2]);
            const nx = Number(source[p]), nz = Number(source[p + 2]);
            const rear = nz < -0.95 && Math.abs(z + d / 2) < 1e-4;
            const outer = rear || (Math.abs(nx) > 0.95 && Math.abs(x - Math.sign(nx) * w / 2) < 1e-4);
            if (outer && signed) {
              // At either house the exposed lip should inherit the same
              // colour and world UV as the crown, even at the buried toe.
              const mate = source.findIndex((ny, j) => j % 3 === 1 && ny > 0.95 &&
                m.positions[j - 1] === x && m.positions[j + 1] === z);
              if (mate < 0 || Number(m.normals[p + 1]) < 0.9999) throw Error("Uncovered low bench " + plot.id);
              const a = (mate - 1) / 3;
              for (let k = 0; k < 3; k++) if (m.colors[a * 4 + k] !== m.colors[v * 4 + k])
                throw Error("Discontinuous turf colour");
              if (m.surfaceMap) for (const k of [0, 1]) if (m.surfaceMap.uv[a * 2 + k] !== m.surfaceMap.uv[v * 2 + k])
                throw Error("Discontinuous turf grain");
              const q = offset(plot.at, plot.yaw, x, z);
              const soilAt = ground.sample(q.x, q.z);
              if (soilAt) {
                const lip = plot.at.y + Number(m.positions[mate]) - soilAt.y;
                min = Math.min(min, lip);
                max = Math.max(max, lip);
                if (rear || nx > 0.95) checked.add(plot.id + (rear ? ":back" : ":right"));
              }
              rolled++;
            } else if (!outer) {
              // Hard retaining returns, path sides and cutouts stay mineral.
              const red = Number(m.colors[v * 4]);
              if (Math.min(Math.abs(red - 0.345), Math.abs(red - 0.192)) > 1e-6)
                throw Error("Lost retaining face");
              if (m.surfaceMap && Math.abs(Number(m.surfaceMap.uv[v * 2 + 1]) - y * 0.72) > 1e-5)
                throw Error("Retaining UV no longer follows the cut");
              stone++;
            }
            continue;
          }
          if (normal < 0.95 || lod === 2) continue;
          const c = soil(offset(plot.at, plot.yaw, Number(m.positions[p]), Number(m.positions[p + 2])));
          if (!c) continue;
          for (const k of [0, 1, 2] as const) {
            const target = c[k];
            peak = Math.max(peak, Math.abs(Number(m.colors[v * 4 + k]) - target));
          }
          tops++;
        }
        drop = Math.max(drop, high - low);
      }
    }
    console.log("BenchSoil", JSON.stringify({ lod, snow, plots: plots.length, bytes, tops, sides, peak, paths, drop, stone, rolled, min, max }));
    expect(plots.length).toBeGreaterThanOrEqual(2);
    expect(stock.size).toBe(lod === 2 ? 0 : 1);
    expect(sides).toBeGreaterThan(64);
    expect(stone).toBeGreaterThan(64);
    expect(rolled).toBeGreaterThan(8);
    expect(checked.size).toBe(4);
    expect(min).toBeGreaterThan(0.07);
    expect(max).toBeLessThan(0.25);
    expect(paths).toBeGreaterThanOrEqual(plots.length);
    expect(drop).toBeGreaterThan(0.23);
    if (lod !== 2) expect(tops).toBeGreaterThan(8);
    expect(peak).toBeLessThan(1e-6);
  }
}, 24000);

// Compare actual roots (including offset sister shoots) to AutoSim's
// walkable triangles, not to the garden planner's own support formula.
it("plants tilted garden beds on their physical ramp triangles", async () => {
  const scene = eastSlope(0);
  const session = openVectorGeneration(scene);
  const page = {x: 2, z: 1};
  for (const lod of [1, 0] as const) {
    const {instances, issues} = await session.page({page, lod});
    expect(issues).toEqual([]);
    const sites = groundOwners(instances);
    const apron = sites.filter(s => s.owner.params?.landing === 2.65);
    const grid = new SurfaceGrid(pageBounds(page));
    for (const {owner} of apron) for (const tile of owner.meshes)
      if (tile.groundProfile === "sod") Array.from(grid.add(owner, tile));
    const seen = new Set<string>();
    let rooted = 0, incline = 0, worst = 0, normal = 0;
    // Two obliquely oriented private home fronts, wholly inside the
    // page supported by the independent contact grid.
    for (const [x, z] of [[38, 17], [36, 22]] as const) {
      for (let tx=x-1; tx<=x+1; tx++) for (let tz=z-1; tz<=z+1; tz++) {
        const roots = bladeRoots(sites, instances, scene.seed, tx, tz);
        if (roots.length*6>MAX_BLADES) throw Error("Grass upload budget");
        for (const r of roots) {
          if (!apron.some(s => s.owner.id === r.owner)) continue;
          const h = grid.sample(r.x, r.z);
          if (h?.kind !== "walk") throw Error("Outside signed garden " + r.owner);
          const error = Math.abs(h.y-r.y);
          worst = Math.max(worst, error);
          normal = Math.max(normal, Math.abs((r.gx ?? 0)+h.nx/h.ny), Math.abs((r.gz ?? 0)+h.nz/h.ny));
          rooted++;
          if (Math.hypot(h.nx, h.nz) > 0.003) {
            incline++;
            seen.add(r.owner);
          }
        }
      }
    }
    console.log("GardenBearing", JSON.stringify({lod, rooted, incline, worst, normal, houses: seen.size}));
    expect(incline).toBeGreaterThan(120);
    expect(seen.size).toBeGreaterThanOrEqual(2);
    expect(worst).toBeLessThan(1e-6);
    expect(normal).toBeLessThan(1e-6);
  }
}, 24000);

// Swale plants are baked into the per-garden flora draw, not a second
// walkable surface and not the camera's dynamic foreground blade field.
it("roots radial blades along the swale without planting the gate or kerb", async () => {
  const session = openVectorGeneration(eastSlope(0));
  const page = { x: 2, z: 1 };
  for (const lod of [1, 0, 2] as const) {
    const result = await session.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    const layers = result.instances.filter(s => s.providerId === "generation:garden-grass");
    if (lod === 2) {
      expect(layers).toHaveLength(0);
      continue;
    }
    const stock = new Set<Uint8Array>();
    let tufts = 0, anchored = 0, err = 0;
    for (const layer of layers) {
      const key = layer.id.slice(0, -":sward".length);
      const surface = result.instances.find(i => i.id === key + ":paving");
      if (!surface || !surface.params) throw Error("Missing garden");
      const grid = new SurfaceGrid(pageBounds(page));
      for (const tile of surface.meshes) if (tile.part.startsWith("swale")) Array.from(grid.add(surface, tile));
      const end = Number(surface.params.depth) / 2;
      const start = end - Number(surface.params.apron) + 1.9;
      const drive = Number(surface.params.drive);
      const m = layer.meshes[0];
      if (!m?.surfaceMap || layer.meshes.length !== 1) throw Error("Garden foliage draw count");
      stock.add(m.surfaceMap.rgba);
      const p = m.positions;
      // Each radial spray has three shared feet and three distinct tips.
      // Verify the actual packet stream, including its physical contact.
      for (let j = 0; j < p.length; j += 3) {
        if (Number(p[j + 2]) < start) continue;
        const area = (Number(p[j+6])-Number(p[j])) * (Number(p[j+14])-Number(p[j+2])) -
          (Number(p[j+12])-Number(p[j])) * (Number(p[j+8])-Number(p[j+2]));
        if (!(area > 0.0001)) throw Error("Flat swale sheet");
        for (let k=j; k<j+18; k+=3) {
          const x = Number(p[k]), z = Number(p[k+2]);
          if (!(z>start && z<end-0.28 && Math.abs(x-drive)>(drive ? 1.63 : 0.83)))
            throw Error("Blocked walk or drive " + key);
          if (Number(m.surfaceMap.uv[k / 3 * 2 + 1]) > 0.22) throw Error("Projected a blade card");
          if ((k-j)%6 === 0) {
            const q = offset(layer.at, layer.yaw, x, z);
            const hit = grid.sample(q.x,q.z);
            if (hit) {
              err = Math.max(err, Math.abs(hit.y - (layer.at.y+Number(p[k+1])) - 0.004));
              anchored++;
            }
            if (Number(p[k+4])-Number(p[k+1])<0.02) throw Error("Collapsed sedge");
          }
        }
        tufts++;
        j += 15;
      }
    }
    console.log("SwaleSpray", JSON.stringify({lod, bytes, tufts, anchored, err}));
    expect(err).toBeLessThan(1e-5);
    expect(tufts).toBeGreaterThan(20);
    expect(anchored).toBeGreaterThan(40);
    expect(stock.size).toBe(1);
  }
}, 23000);

// The first (+X) and last (-X) addresses flank a real junction setback.
// Their local paths must meet an actual continuous public sidewalk; a
// patch of turf or a vehicular road hit is not evidence of walk access.
it("returns the blind garden ends to turf but keeps each public walking link", async () => {
  const run = openVectorGeneration(eastSlope(0));
  const page = {x:2, z:1};
  for (const lod of [1, 0, 2] as const) {
    const {instances,issues,dependencies} = await run.page({page,lod});
    expect(issues).toEqual([]);
    const roads = new SurfaceGrid(pageBounds(page));
    // The endpoint on the south bank can lie on a road whose pivot
    // is in the previous page. Use only dependencies actually declared by
    // the lease owner, with the same crop as the native foreground.
    const ids = new Set<string>();
    function add(rows: readonly Instance[]) {
      for (const item of rows) if (item.classId === "road" || item.classId === "junction") {
        if (ids.has(item.id)) throw Error("Repeated road owner " + item.id);
        ids.add(item.id);
        for (const mesh of item.meshes) Array.from(roads.add(item,mesh));
      }
    }
    add(instances);
    const resident = ids.size;
    for (const source of dependencies) {
      const lease = await run.page({page:source,lod,crop:pageBounds(page)});
      expect(lease.issues).toEqual([]);
      add(lease.instances);
    }
    console.log("GardenOwners", JSON.stringify({lod,resident,total:ids.size,dependencies}));
    let step = 0, transitions = 0, checked = 0;
    for (const [row,side] of [['4,-1,"w",0]',1], ['4,0,"w",2]',-1]] as const) {
      const yard = instances.find(i => i.id.endsWith(row + ":paving"));
      if (!yard?.params) throw Error("Missing hill garden " + row);
      const p=yard.params;
      if (side > 0) expect(p.gardenEnd).toBe(side);
      else expect(p.isolatedWalk).toBe(true);
      const w=Number(p.width), end=Number(p.depth)/2, front=end-Number(p.apron), slot=Number(p.drive);
      const home=front-Number(p.garden);
      const walks=new SurfaceGrid(pageBounds(page));
      const returnSoil=new SurfaceGrid(pageBounds(page));
      for (const tile of yard.meshes) {
        if (tile.material==="paving") Array.from(walks.add(yard,tile));
        if (tile.material==="garden-soil") Array.from(returnSoil.add(yard,tile));
      }
      const sample=(g:SurfaceGrid, x:number, z:number) => {
        const q=offset(yard.at,yard.yaw,x,z);
        return g.sample(q.x,q.z);
      };
      // Stay 3 cm inside each private edge. Without this correction the
      // exposed end has a 7–12 m dead strip of paving over the grass.
      const x=side*(w/2-.03);
      for (const dz of [.05,.95,1.85]) {
        expect(sample(walks,x,front+dz)).toBeUndefined();
        expect(sample(returnSoil,x,front+dz)?.kind).toBe("walk");
        if (side > 0) expect(sample(walks,-x,front+dz)?.kind).toBe("walk");
        else {
          expect(sample(walks,-x,front+dz)).toBeUndefined();
          expect(sample(returnSoil,-x,front+dz)?.kind).toBe("walk");
        }
      }
      for (const lateral of [-.6, 0, .6]) {
        // Walk through the gate, follow the private lane only when a
        // garage requires it, cross the verge and join the public side.
        let last: number | undefined;
        const touch = (grid: SurfaceGrid, u: number, v: number) => {
          const point=sample(grid,u,v);
          if (point?.kind !== "walk") throw Error("No walking surface " + JSON.stringify([row,lod,u,v,point,offset(yard.at,yard.yaw,u,v),[...ids]]));
          if (last !== undefined) step=Math.max(step,Math.abs(point.y-last));
          last=point.y;
          checked++;
        };
        for (let z=home+.15; z<front+.95; z+=.12) touch(walks,lateral,z);
        const cross=Math.ceil(Math.abs(slot)/.12);
        for (let k=0;k<cross;k++) touch(walks,slot*k/cross+lateral,front+.95);
        for (let z=front+.95;z<end;z+=.12) touch(walks,slot+lateral,z);
        touch(walks,slot+lateral,end-.006);
        touch(roads,slot+lateral,end+.006);
        touch(roads,slot+lateral,end+.24);
        transitions++;
      }
    }
    console.log("GardenEnds", JSON.stringify({lod,transitions,step,checked}));
    expect(transitions).toBe(6);
    expect(step).toBeLessThan(0.04);
  }
}, 25000);

// Signed ends clip only a *blind* side. Keep a complete crossing whether
// the attached garage lands on this side or the opposite one.
it("aligns blind garden ends to both garage hands and rejects contradictory leases", async () => {
  const setup = { layout: "garden-home", width: 22.4, depth: 33, apron: 4.5, rise: 0.23, garden: 9.8, landing: 2.65 };
  const request = { id: "end", seed: 131, classId: "public-paving", lod: 1 as const };
  for (const gardenEnd of [1,-1] as const) for (const drive of [-7.25,0,7.25]) {
    const r = await pavingProvider.build({ ...request, params: { ...setup, drive, gardenEnd } });
    if (!r.asset) throw Error("Missing private lane");
    let area = 0, walks = 0;
    for (const m of r.asset.meshes) {
      const x = m.positions.filter((_,i)=>i%3===0), z = m.positions.filter((_,i)=>i%3===2);
      area += (Math.max(...x) - Math.min(...x)) * (Math.max(...z) - Math.min(...z));
      if (!m.part.startsWith("walk")) continue;
      expect(Math.min(...x)).toBeCloseTo(gardenEnd < 0 ? Math.min(-1.13,drive < 0 ? drive - 1.63 : 0) : -11.2,4);
      expect(Math.max(...x)).toBeCloseTo(gardenEnd > 0 ? Math.max(1.13,drive > 0 ? drive + 1.63 : 0) : 11.2,4);
      walks++;
    }
    expect(walks).toBe(1);
    expect(area).toBeCloseTo(setup.width * setup.depth,3);
  }
  for (const extra of [{ gardenEnd:0 },{ gardenEnd:1,isolatedWalk:true }] as const) {
    const r = await pavingProvider.build({ ...request, params:{ ...setup,drive:0,...extra } });
    expect(r.asset).toBeUndefined();
  }
});

it("ties uphill apartment beds to native crowns rather than the graded ramp", async () => {
  const page = { x: 1, z: 1 };
  const run = openVectorGeneration(eastSlope(0));
  for (const lod of [1, 0, 2] as const) {
    const result = await run.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    const soil = nativeSoil(result.instances);
    const stock = new Set<Uint8Array>();
    let marked = 0;
    let pads = 0, tops = 0, sides = 0, walks = 0, peak = 0;
    for (const i of result.instances) {
      if (i.params?.layout !== "slab-court" || !i.id.endsWith(":terrace")) continue;
      pads++;
      const address = Math.hypot(i.at.x - 231.26963586, i.at.z - 147.42839824) < .001;
      for (const m of i.meshes) {
        if (m.material !== "garden-soil") {
          expect(m.groundProfile).toBeUndefined();
          if (m.part.startsWith("walk")) walks++;
          continue;
        }
        if (!m.colors || !m.normals) throw Error("Missing terraced soil");
        expect(m.groundProfile).toBe(lod === 2 ? undefined : "sod");
        if (m.surfaceMap) stock.add(m.surfaceMap.rgba);
        for (let j = 0; j < m.positions.length; j += 3) {
          const n = Number(m.normals[j + 1]);
          if (Math.abs(n) < 0.1) {
            const red = Number(m.colors[j / 3 * 4]);
            if (Math.min(Math.abs(red - 0.345), Math.abs(red - 0.192)) > 1e-6)
              throw Error("Lost apartment retaining face");
            sides++;
          }
          if (n < 0.95) continue;
          const c = soil(offset(i.at, i.yaw, Number(m.positions[j]), Number(m.positions[j + 2])));
          if (!c) continue;
          for (const k of [0, 1, 2] as const)
            peak = Math.max(peak, Math.abs(Number(m.colors[j / 3 * 4 + k]) - c[k] * (lod === 2 ? aggregateTint("soil")[k] ** 2.2 : 1)));
          tops++;
          if (address) marked++;
        }
      }
    }
    console.log("RampSoil", JSON.stringify({ lod, pads, sides, tops, walks, bytes, peak, marked, maps:stock.size }));
    expect(pads).toBeGreaterThan(3);
    expect(walks).toBeGreaterThanOrEqual(pads * 2);
    expect(sides).toBeGreaterThan(20);
    expect(marked).toBeGreaterThan(2);
    expect(tops).toBeGreaterThan(12);
    expect(stock.size).toBe(lod === 2 ? 0 : 1);
    expect(peak).toBeLessThan(0.000001);
  }
}, 28000);

// Public gardens have paved internal destinations, not a homogeneous soil
// plane. Check the admitted site itself, not a dimension-only prototype.
for (const [seed, snow] of [[101, 0], [176, 0.78]] as const)
  it("ties civic lawns to the real terrain while retaining public routes, seed " + String(seed), async () => {
    const source = russiaWorldExamples.find(e => e.map.seed === seed)?.map;
    if (!source) throw Error("Missing ordinary Russian city");
    const map = snow ? { ...source, context: { ...source.context, winter: 1, snow } } : source;
    const run = openVectorGeneration(map);
    const page = { x: 0, z: 0 };
    for (const lod of [1, 0, 2] as const) {
      const result = await run.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
      expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
      const soil = nativeSoil(result.instances);
      const shared = new Set<Uint8Array>(), layouts = new Set<string>();
      let vertices = 0, peak = 0, solid = 0, focus = 0, gates = 0;
      for (const site of result.instances) {
        const { params } = site;
        if (site.classId !== "public-paving" || !params ||
          (params.layout !== "play" && params.layout !== "square" &&
           params.layout !== "pocket" && params.layout !== "walk")) continue;
        layouts.add(params.layout);
        const raw = await pavingProvider.build({ id: site.id, seed, classId: site.classId, params,
          ...(site.context && { context: site.context }), lod });
        if (!raw.asset) throw Error("Missing original open garden " + site.id);
        expect(site.meshes.length).toBe(raw.asset.meshes.length);
        for (const [index, m] of site.meshes.entries()) {
          const stock = raw.asset.meshes[index];
          if (!stock) throw Error("Unplanned extra geometry");
          if (m.material !== "garden-soil") {
            expect(m).toEqual(stock);
            solid++;
            if (m.part.startsWith("focus")) focus++;
            if (m.part.startsWith("gate")) gates++;
            continue;
          }
          expect(m.positions).toEqual(stock.positions);
          expect(m.normals).toEqual(stock.normals);
          expect(m.indices).toEqual(stock.indices);
          expect(m.surfaces).toEqual(stock.surfaces);
          if (!m.colors) throw Error("Missing public soil");
          if (lod === 2) {
            expect(m.surfaceMap).toBeUndefined();
            expect(m.groundProfile).toBeUndefined();
            expect(m.color).toEqual(aggregateTint("soil"));
            continue;
          }
          if (!m.surfaceMap || m.groundProfile !== "sod") throw Error("Missing terrain stock");
          shared.add(m.surfaceMap.rgba);
          for (let j = 0; j < m.positions.length; j += 3) {
            const p = offset(site.at, site.yaw, Number(m.positions[j]), Number(m.positions[j + 2]));
            const c = soil(p);
            if (!c) continue;
            for (const k of [0, 1, 2] as const)
              peak = Math.max(peak, Math.abs(Number(m.colors[j / 3 * 4 + k]) - c[k]));
            vertices++;
          }
        }
      }
      console.log("CivicSoil", JSON.stringify({ seed, snow, lod, plots: [...layouts], solid,
        focus, gates, vertices, peak, bytes, shared: shared.size }));
      expect(solid).toBeGreaterThan(3);
      expect(focus).toBeGreaterThan(0);
      expect(gates).toBeGreaterThan(0);
      if (seed === 101) expect(layouts.has("square")).toBe(true);
      expect(shared.size).toBe(lod === 2 ? 0 : 1);
      if (lod < 2) expect(vertices).toBeGreaterThan(48);
      expect(peak).toBeLessThan(0.000001);
    }
  }, 28000);
