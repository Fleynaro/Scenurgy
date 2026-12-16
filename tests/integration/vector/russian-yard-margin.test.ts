import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, type Instance } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
/* eslint-disable no-restricted-imports -- Compare actual native geometry to the uncoloured paving provider. */
import { pavingProvider } from "../../../asset-packs/generation/urban/forecourt";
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
