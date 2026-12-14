import { expect } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

type Point = readonly [number, number, number];
const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Do not use the writer's pad, stock, or landing helpers. Rebuild a common
// origin from the signed page indices before comparing either triangle stream.
async function observe(field: SiteFrontier, lot: StreetPlot, where: Cell, owner: string | null) {
  const page = pageOf(where),
    mesh = buildFrontierBlock(field, page).geometry;
  if (!mesh) throw Error("Missing frontage page");
  const pitch = field.plan.cellSize;
  expect(verifyFrontierStock(field, page, mesh)).toBe(true);
  expect(supportsFrontierArms(field, page, mesh)).toBe(true);
  const surfaces = await readSiteSurfaces(
    mesh,
    {
      placed: field.growth?.plots(page).map((p) => p.item) ?? [],
      cellSize: pitch,
      size: frontierSide,
    },
    new AbortController().signal,
  );
  const solid = surfaces?.contacts.find((c) => c.owner === owner);
  if (!solid) throw Error("Uncooked frontage");
  if (owner === null) expect(supportsDryApproaches(field, mesh, solid, page)).toBe(true);
  const origin = (a: 0 | 1) =>
    (page[a] * frontierSide + (frontierSide - 1) / 2 - lot.item.at[a]) * pitch;
  const point = (positions: Float32Array, index: number): Point => [
    Number(positions[index * 3]) + origin(0),
    Number(positions[index * 3 + 1]) - lot.item.y,
    Number(positions[index * 3 + 2]) + origin(1),
  ];
  const walk: Point[] = [],
    doors: Point[] = [],
    body: Point[] = [];
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      if (run.owner !== owner) continue;
      const isWalk =
        run.part === (owner ? "frontage.walk" : "path") ||
        (!owner && run.part.startsWith("street.promenade.") && run.part.includes(".landing."));
      if (!owner && !isWalk) continue;
      const isDoor =
        run.part.includes(".f0.") &&
        (/\.entry\.(left|right)\.(glass|panel|wood)$/.test(run.part) ||
          run.part.includes(".door.leaf."));
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
        const p = point(batch.positions, Number(batch.indices[i]));
        (isWalk ? walk : body).push(p);
        if (isDoor) doors.push(p);
      }
    }
  // Only positions referenced by the separately cooked indices count.
  const touches = (p: Point) =>
    solid.indices.some((i) => distance(point(solid.positions, i), p) < 1e-5);
  return { walk, doors, body, touches, mesh, page };
}

function pad(lot: StreetPlot, pitch: number) {
  const { item, front } = lot;
  const dx = Math.sign(front[0] - item.at[0]),
    dz = Math.sign(front[1] - item.at[1]);
  const exceed = ([x, , z]: Point) =>
    Math.max(
      Math.abs(x * dz - z * dx) - (item.width * pitch) / 2,
      Math.abs(x * dx + z * dz) - (item.depth * pitch) / 2,
    );
  return { dx, dz, exceed };
}

/** @param field - Independently recovered ordinary signed world.
 * @param lot - One required address with a separately measured building pose.
 * @param doorStation - Station on the actual entry fragment for split foundations.
 * @returns The actual indexed front door plane along the native normal. */
export async function inspectMetricFront(
  field: SiteFrontier,
  lot: StreetPlot,
  doorStation: Cell = lot.item.at,
) {
  const { frontNormal: n, item } = lot;
  if (!n) throw Error("Missing metric facade");
  const road = await observe(field, lot, lot.front, null);
  const { walk, body, doors, touches, mesh, page } = await observe(
    field,
    lot,
    doorStation,
    item.id,
  );
  const { exceed } = pad(lot, field.plan.cellSize);
  expect(walk).toHaveLength(12);
  expect(doors.length).toBeGreaterThan(0);
  expect(body.every((p) => exceed(p) < 1e-5)).toBe(true);
  expect(walk.every((p) => exceed(p) < 1e-5 && Math.abs(p[1] - 0.045) < 1e-5 && touches(p))).toBe(
    true,
  );
  const along = ([x, , z]: Point) => (x * n[0] + z * n[1]) / Math.hypot(...n);
  const door = Math.min(...doors.map(along));
  const [a, b, c, , , d, e, f, g, , , h] = walk;
  if (!a || !b || !c || !d || !e || !f || !g || !h) throw Error("Incomplete native joint");
  // Both ends of the first edge are on the actual rotated door. Its two
  // nose corners stand in free space, *then* the paving may turn to the lip.
  for (const p of [a, d]) expect(along(p)).toBeCloseTo(door, 4);
  expect(Math.abs(a[0] - d[0])).toBeGreaterThan(0.01);
  expect(Math.abs(a[2] - d[2])).toBeGreaterThan(0.01);
  expect(Math.min(along(b), along(c)) - Math.max(...body.map(along))).toBeGreaterThan(0.0249);
  expect(distance(b, e)).toBeLessThan(1e-5);
  expect(distance(c, h)).toBeLessThan(1e-5);
  for (const p of [f, g]) {
    expect(road.walk.some((q) => distance(p, q) < 1e-5)).toBe(true);
    expect(road.touches(p)).toBe(true);
  }
  const moved = {
    ...mesh,
    batches: mesh.batches.map((batch) => {
      const strip = batch.parts.find((p) => p.owner === item.id && p.part === "frontage.walk");
      if (!strip) return batch;
      const positions = batch.positions.slice();
      const k = 3 * Number(batch.indices[strip.firstFace * 3 + 1]);
      positions[k] = Number(positions[k]) + 0.02;
      return { ...batch, positions };
    }),
  };
  expect(verifyFrontierStock(field, page, moved)).toBe(false);
  return { door };
}

/** @param field - Reopened field. @param lot - A real, still cardinal owner.
 * @param normal - Geometrically plausible street normal to test, not a grant.
 * @returns Measured overrun in metres if the stock were forced to turn. */
export async function forcedOverrun(field: SiteFrontier, lot: StreetPlot, normal: Cell) {
  const { dx, dz, exceed } = pad(lot, field.plan.cellSize);
  const { body } = await observe(field, lot, lot.item.at, lot.item.id);
  const sin = (normal[0] * dz - normal[1] * dx) / Math.hypot(...normal);
  const cos = (normal[0] * dx + normal[1] * dz) / Math.hypot(...normal);
  expect(body.every((p) => exceed(p) < 1e-5)).toBe(true);
  return Math.max(...body.map(([x, y, z]) => exceed([x * cos + z * sin, y, z * cos - x * sin])));
}
