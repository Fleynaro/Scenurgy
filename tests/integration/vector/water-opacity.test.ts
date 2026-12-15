import { expect, it } from "vitest";
import { pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";
import { hasVertexAlpha } from "../../../apps/client/generation/channels";

function polygon(role: "sea" | "land" | "lake", south: number, north: number) {
  const points = [
    { x: -365, z: south },
    { x: 292, z: south },
    { x: 292, z: north },
    { x: -365, z: north },
  ];
  return { kind: "area" as const, role, id: role, points };
}
const map: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 46671,
  features: [polygon("sea", -582, 795), polygon("land", -44, 527), polygon("lake", 24, 73)],
};

function opacity(x: number, z: number, far = false) {
  const bounds = pageBounds({ x, z });
  const fields = surfaceMeshes(bounds, surfaceFor(map), () => false, undefined, undefined, far);
  const sheet = fields.find((i) => i.classId === "water")?.meshes[0];
  if (!sheet?.colors || !sheet.opacity) throw Error("Missing water");
  expect(sheet.opacity).toBeLessThan(1);
  expect(hasVertexAlpha(sheet)).toBe(true);
  const line = new Map<number, number>();
  for (let i = 0; i < sheet.positions.length; i += 3) {
    if (Number(sheet.positions[i]) + bounds.min.x !== 0) continue;
    line.set(
      Number(sheet.positions[i + 2]) + bounds.min.z,
      sheet.opacity * Number(sheet.colors[(4 * i) / 3 + 3]),
    );
  }
  return line;
}
it("attenuates deep inland water continuously without closing the sea or the shallow bank", () => {
  const lake = opacity(-1, 0);
  expect(lake).toEqual(opacity(0, 0, true));
  expect(lake.get(24)).toBeCloseTo(0.86, 5);
  expect(lake.get(28)).toBeGreaterThan(0.86);
  expect(lake.get(28)).toBeLessThan(Number(lake.get(32)));
  expect(lake.get(32)).toBeLessThan(Number(lake.get(40)));
  expect(lake.get(40)).toBeGreaterThan(0.995);
  const sea = opacity(-1, -1);
  expect(sea.size).toBeGreaterThan(10);
  for (const value of sea.values()) expect(value).toBeCloseTo(0.86, 5);
});
