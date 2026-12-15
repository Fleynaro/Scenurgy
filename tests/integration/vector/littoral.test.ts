import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import type { VectorMap } from "@scenurgy/generation-pack";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { expect, it } from "vitest";

function area(
  id: string,
  role: "sea" | "land" | "mountain" | "city",
  a: number,
  b: number,
  c: number,
  d: number,
) {
  return {
    kind: "area" as const,
    id,
    role,
    points: [
      { x: a, z: b },
      { x: c, z: b },
      { x: c, z: d },
      { x: a, z: d },
    ],
  };
}
const bay = area("bay", "sea", -1024, -850, 1024, 970);
const plain = area("island", "land", -180, 0, 264, 288);
const range = area("bluff", "mountain", -150, 8, 145, 280);
function survey(...more: VectorMap["features"]) {
  return surfaceFor({ version: 1, mode: "exterior", seed: 44288, features: [bay, plain, ...more] });
}
it("distinguishes headlands, channel marsh and open dry sand without nudging the authored tide line", () => {
  const coast = survey();
  const shore = survey(area("breakwater", "land", -255, -172, 235, -44));
  const cliffs = survey(range);
  const urban = survey(range, area("front", "city", -123, 5, 117, 230));
  const at = { x: 0, z: 12 };
  expect(coast.knot(0, 12).bankProfile).toEqual({ rock: 0, marsh: 0 });
  expect(shore.knot(0, 12).bankProfile?.marsh).toBeGreaterThan(0.8);
  expect(cliffs.knot(0, 12).bankProfile?.rock).toBeGreaterThan(0.85);
  expect(coast.knot(-176, 8).bankProfile?.rock).toBeGreaterThan(0.24);
  expect(cliffs.groundAt(at)).toBeGreaterThan(coast.groundAt(at) + 1);
  expect(urban.groundAt(at)).toBeCloseTo(coast.groundAt(at), 4);
  for (const field of [coast, shore, cliffs, urban]) {
    for (const z of [-4, -1, 0, 1, 4]) {
      const p = { x: 0, z };
      expect(field.seaDistance(p)).toBeCloseTo(z, 6);
      expect(field.groundAt(p)).toBeCloseTo(z * 0.125, 6);
    }
    const a = field.landscape.shoreline?.at({ x: -0.001, z: 9 });
    const b = field.landscape.shoreline?.at({ x: 0.001, z: 9 });
    expect(a?.rock).toBeCloseTo(Number(b?.rock), 3);
    expect(a?.marsh).toBeCloseTo(Number(b?.marsh), 3);
  }
});

it("leaves long sheltered banks and accessible sand pockets on both developed islands", () => {
  const map = urbanExamples.find((e) => e.name === "Island causeway")?.map;
  if (!map) throw new Error("Missing island demonstration");
  const coast = surfaceFor(map);
  let islands = 0;
  for (const f of map.features) {
    if (f.kind !== "area" || f.role !== "land") continue;
    islands++;
    let sand = 0,
      marsh = 0,
      stone = 0,
      longest = 0,
      run = 0;
    for (let i = 0; i < f.points.length; i++) {
      const a = f.points.at(i - 1),
        b = f.points[i];
      if (!a || !b) continue;
      const size = Math.hypot(b.x - a.x, b.z - a.z),
        u = (b.x - a.x) / size,
        v = (b.z - a.z) / size;
      const steps = Math.ceil(size / 6);
      const pitch = size / steps;
      for (let j = 0; j < steps; j++) {
        const center = { x: a.x + (j + 0.5) * pitch * u, z: a.z + (j + 0.5) * pitch * v };
        const side = coast.seaDistance({ x: center.x - 3 * v, z: center.z + 3 * u }) > 0 ? 1 : -1;
        const p = { x: center.x - 12 * v * side, z: center.z + 12 * u * side };
        const profile = coast.landscape.shoreline?.at(p);
        if (!profile || coast.seaDistance(p) < 4) continue;
        if (profile.rock + profile.marsh < 0.44) {
          sand += pitch;
          run = 0;
        } else {
          if (profile.rock > profile.marsh) stone += pitch;
          else marsh += pitch;
          run += pitch;
          longest = Math.max(longest, run);
        }
      }
    }
    expect(Math.min(marsh, stone, sand)).toBeGreaterThan(120);
    expect(longest).toBeGreaterThan(180);
    expect(sand).toBeLessThan(stone + marsh);
  }
  expect(islands).toBe(2);
});
