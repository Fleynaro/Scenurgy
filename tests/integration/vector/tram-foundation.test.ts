import { it, expect } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";

it("embeds the terminal on slight cross slopes without raising either running edge", async () => {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed: 39,
    context: { density: 0.9 },
    features: [
      {
        kind: "area",
        id: "Central",
        role: "city",
        points: [
          { x: -610, z: -610 },
          { x: 610, z: -610 },
          { x: 610, z: 610 },
          { x: -610, z: 610 },
        ],
      },
    ],
  };
  const terrain = surfaceFor(map);
  const packet = await openVectorGeneration(map).page({ page: { x: 3, z: -4 }, lod: 1 });
  expect(packet.issues).toEqual([]);
  const shed = packet.instances.find((i) => i.classId === "tram-depot");
  if (!shed) throw Error("Missing terminal");
  const c = Math.cos(shed.yaw),
    s = Math.sin(shed.yaw);
  const rims = new Map<string, number[]>(),
    tips = new Set<number>();
  // Measure the real generated corners, not a nominal AABB. Only the
  // unchamfered apron can touch both edges of the reserved rectangle.
  for (const m of shed.meshes)
    for (const ix of m.indices) {
      const x = Number(m.positions[3 * ix]),
        y = Number(m.positions[3 * ix + 1]),
        z = Number(m.positions[3 * ix + 2]);
      if (Math.abs(z + 17) < 1e-5 && Math.abs(y + shed.at.y - 5.113) < 1e-5)
        tips.add(Math.round(10000 * x));
      if (Math.abs(Math.abs(x) - 13) > 1e-5 || Math.abs(Math.abs(z) - 17) > 1e-5) continue;
      const key = [x, z].join(",");
      let data = rims.get(key);
      if (!data) {
        data = [];
        rims.set(key, data);
      }
      data.push(y + shed.at.y);
    }
  expect(rims.size).toBe(4);
  for (const [key, ys] of rims) {
    const [x = 0, z = 0] = key.split(",").map(Number);
    const at = { x: shed.at.x + x * c + z * s, z: shed.at.z - x * s + z * c };
    const lo = Math.min(...ys),
      hi = Math.max(...ys);
    // Test both signs even on flat terrain. At these corners the synthetic
    // grades reach +/- 26 mm and +/- 39 mm, inside the allowed bearing.
    for (const ground of [
      terrain.groundAt(at),
      5 - 0.002 * x,
      5 + 0.002 * x,
      5 - 0.003 * x,
      5 + 0.003 * x,
    ]) {
      expect(lo).toBeLessThan(ground);
      expect(hi).toBeGreaterThan(ground);
    }
    expect(lo).toBeCloseTo(4.95, 5);
    expect(hi).toBeCloseTo(5.098, 5);
  }
  for (const track of [-1.54, 1.54])
    for (const side of [-0.7175, 0.7175])
      for (const edge of [-0.039, 0.039])
        expect(tips.has(Math.round(10000 * (track + side + edge)))).toBe(true);
}, 15000);
