import { expect, it } from "vitest";
import { panelWindow } from "../../apps/client/games/space/instruments/panel-aperture";
type P = readonly [number, number];
function windowFor(p: readonly P[], more: readonly number[] = []) {
  const indices = p.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
  return panelWindow(Float32Array.from([...p.flatMap(([x, y]) => [x, 1 - y]), ...more]), indices);
}
it("keeps stock rectangular instruments unchanged, even if a retainer shares the position buffer", () => {
  expect(
    windowFor(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      [-2, -2, 2, 2],
    ),
  ).toBeUndefined();
});
it("fits a useful full artwork window inside an asymmetric tapered glass", () => {
  const poly = [
    [0.3, 0],
    [0.62, 0],
    [1, 0.52],
    [0.96, 0.79],
    [0.81, 1],
    [0.12, 1],
    [0, 0.81],
    [0.08, 0.38],
  ] as const;
  const w = windowFor(poly)!;
  expect(w).toBeDefined();
  expect(w.y).toBeGreaterThan(0.1);
  expect(w.width * w.height).toBeGreaterThan(0.42);
  for (const [x, y] of [
    [w.x, w.y],
    [w.x + w.width, w.y],
    [w.x, w.y + w.height],
    [w.x + w.width, w.y + w.height],
  ])
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i]!,
        [bx, by] = poly[(i + 1) % poly.length]!;
      expect((bx - ax) * (y! - ay) - (by - ay) * (x! - ax)).toBeGreaterThan(0);
    }
});
it("is invariant to index winding and duplicated triangle vertices", () => {
  const p = [
    [0.18, 0],
    [0.9, 0],
    [1, 0.18],
    [0.78, 1],
    [0.2, 1],
    [0, 0.3],
  ] as const;
  const uv = Float32Array.from(p.flatMap(([x, y]) => [x, 1 - y]));
  const idx = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5];
  const triangles = Float32Array.from(idx.flatMap((v) => [uv[2 * v]!, uv[2 * v + 1]!]));
  expect(panelWindow(triangles, [...idx.keys()].reverse())).toEqual(panelWindow(uv, idx));
});
it("uses the top image coordinate, not bottom-origin UVs", () => {
  const w = windowFor([
    [0.5, 0],
    [1, 1],
    [0, 1],
  ])!;
  expect(w.y).toBeCloseTo(0.51, 1);
  expect(w.y + w.height).toBeGreaterThan(0.97);
});
