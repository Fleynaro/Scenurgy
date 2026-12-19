import type { Vec3 } from "@scenurgy/contracts";
import { expect, it } from "vitest";
import { resolveQuarters } from "../../../asset-packs/star-wars/levels/invisible-hand/generals-quarters/controls";
import { deckFootprint } from "../../../asset-packs/star-wars/levels/invisible-hand/kit/layout";
import {
  handRoomPoint,
  handSalonFixture,
} from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/room-mounts";
import { axisHit, draws, fixture, triangleCount } from "./starship-probes";

const shapes = [
  { length: 926, beam: 97, bridgeHeight: 86 },
  { length: 1329, beam: 108, bridgeHeight: 115 },
] as const;
type Plane = (p: Vec3) => number;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const axes = [0, 1, 2] as const;
const c = resolveQuarters(handSalonFixture);
const head = c.height - c.cowl;
const perimeter = deckFootprint(c);
const chart = ([x, , z]: Vec3, y: number): Vec3 => {
  const section =
    y <= c.sill ? 0 : y <= head ? (y - c.sill) / (head - c.sill) : (c.height - y) / c.cowl;
  const rake = (section * c.rake) / c.halfWidth;
  return [x * (1 + rake), y, z + Math.max(0, z - c.shoulder) * rake];
};

/** Three convex slices of the actual raked opening: sill, window and brow.
 * Shrink the construction witness 35 mm from real contact surfaces. Edges
 * at the seams or skimming a metal gasket do not occupy interior space. */
const room = [
  [0, c.sill],
  [c.sill, head],
  [head, c.height],
].map(([low, high]) => {
  if (low === undefined || high === undefined) throw Error("Missing level section");
  const center: Vec3 = [0, (high + low) / 2, 0];
  const walls = perimeter.map((a, i): Plane => {
    const b = perimeter[(i + 1) % perimeter.length];
    if (!b) throw Error("Open Levels footprint");
    const start = chart(a, low);
    const outward = cross(sub(chart(b, low), start), sub(chart(a, high), start));
    const scale = Math.sign(dot(outward, sub(center, start))) / Math.hypot(...outward);
    return (p) => scale * dot(outward, sub(p, start)) - 0.035;
  });
  return [
    (p: Vec3) => p[1] - Math.max(low, 0.035),
    (p: Vec3) => Math.min(high, c.height - 0.035) - p[1],
    ...walls,
  ];
});

function clip(poly: readonly Vec3[], side: Plane): Vec3[] {
  return poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length] ?? a;
    const A = side(a),
      B = side(b);
    if (A < 0 === B < 0) return A < 0 ? [] : [a];
    const t = A / (A - B);
    const point: Vec3 = [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    return A < 0 ? [point] : [a, point];
  });
}
function crossesInterior(triangle: readonly Vec3[]) {
  return room.some((walls) => {
    let candidate = [...triangle];
    for (const plane of walls) {
      candidate = clip(candidate, plane);
      if (candidate.length < 3) return false;
    }
    const a = candidate[0];
    if (!a) return false;
    for (let i = 1; i + 1 < candidate.length; i++) {
      const b = candidate[i],
        c = candidate[i + 1];
      if (b && c && Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-7) return true;
    }
    return false;
  });
}

it.each(shapes)(
  "mates the painted upper cladding to the unchanged Levels opening at $length m",
  async (p) => {
    const { prepare, build } = await fixture("providence");
    const recipe = await prepare(p);
    const point = (x: number, y: number, z: number) => handRoomPoint("dooku", [x, y, z], p);
    const origin = point(0, 0, 0);
    const localScale = [
      point(1, 0, 0)[0] - origin[0],
      point(0, 1, 0)[1] - origin[1],
      point(0, 0, 1)[2] - origin[2],
    ] as const;
    const aft = point(0, 0, -14)[2];
    for (const level of [0, 1, 2] as const) {
      const built = await build(recipe, level);
      expect(triangleCount(built)).toBeLessThan([45000, 14500, 5400][level] ?? 0);
      const stock = draws(recipe, built).filter((d) => d.part.startsWith("bridge"));
      let piercedGrayPlateRejected = false;
      for (const { mesh, range, part } of stock) {
        const local = (index: number): Vec3 => {
          const vertex = (mesh.indices[index] ?? NaN) * 3;
          return axes.map(
            (j) => ((mesh.positions[vertex + j] ?? NaN) - origin[j]) / localScale[j],
          ) as unknown as Vec3;
        };
        for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k += 3) {
          const triangle = [local(k), local(k + 1), local(k + 2)];
          const ys = triangle.map((v) => v[1]),
            zs = triangle.map((v) => v[2]);
          if (
            Math.max(...ys) > 0.035 &&
            Math.min(...ys) < c.height - 0.035 &&
            Math.max(...zs) > c.aft &&
            Math.min(...zs) < c.shoulder + c.bowRadius + c.rake
          )
            expect(
              crossesInterior(triangle),
              part + " intrudes at " + JSON.stringify(triangle),
            ).toBe(false);
          if (
            !piercedGrayPlateRejected &&
            part === "bridge.salon.visor" &&
            Math.min(...ys) > c.height + 0.05
          ) {
            const down = Math.max(...ys) - (c.height - 0.24);
            piercedGrayPlateRejected = crossesInterior(
              triangle.map(([x, y, z]) => [x, y - down, z]),
            );
          }
        }
      }
      expect(piercedGrayPlateRejected).toBe(true);
      for (const sx of [-7.1, -3.2, 0, 3.2, 7.1]) {
        for (const sy of [1.32, 2.4, 4.7, 7.1, 8.15]) {
          const [x, y] = point(sx, sy, 0);
          const firstOpaque = axisHit(stock, x, y, 2, 1);
          // Old stock was across this full band. With the new cladding only the
          // service body behind the real room may terminate a horizontal ray.
          expect(firstOpaque?.height ?? -Infinity).toBeLessThan(aft);
        }
      }
      for (const x of [-4, 0, 4]) {
        const crown: number[] = [];
        for (const z of [-3, 5, 12]) {
          const [px, y, pz] = point(x, 0, z);
          const top = axisHit(stock, px, pz, 1, 1);
          const floor = axisHit(stock, px, pz, 1, 1, y + 0.008);
          if (!top) throw Error("Missing welded crown");
          expect(top.part).toBe("bridge.salon.visor");
          expect(top.height).toBeGreaterThan(point(x, c.height + 0.27, z)[1]);
          expect(floor?.part).toBe("bridge.salon.chin");
          expect(floor?.height).toBeCloseTo(point(x, -0.048, z)[1], 3);
          crown.push(top.height);
        }
        // The gray roof descends smoothly from the taller aft tower toward
        // the bow; it is not the former separate horizontal cap in gray.
        expect((crown[0] ?? 0) - (crown[2] ?? 0)).toBeGreaterThan(0.65 * localScale[1]);
      }
    }
  },
  30_000,
);
