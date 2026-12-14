import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { createStaticOpticalRays } from "../../../apps/client/perception/static-rays";
import type {
  OpticalRayResult,
  StaticOpticalInstance,
} from "../../../apps/client/perception/static-rays";
import { readingFloor } from "./reading-floor";

type Room = NonNullable<Awaited<ReturnType<typeof readingFloor>>>;
type Piece = Room["table"];

/** @param result - A full-room query, not a mesh isolated by the expected answer.
 * @param stock - The durable owner required to have blocked it.
 * @param part - The physical cut of stock expected first.
 * @param material - Substrate of the actual visible interface, not the whole asset.
 * @returns Distance to the first opaque hit, only after semantic attribution. */
function hits(
  result: OpticalRayResult,
  stock: StaticOpticalInstance,
  part: string,
  material: string,
) {
  expect(result).toMatchObject({
    kind: "Blocked",
    surface: { instance: stock.id, part, slot: part + ".finish" },
    transmission: 0,
    crossings: 1,
  });
  if (result.kind !== "Blocked") throw Error("Unproven furniture interface");
  const slot = stock.prepared.construction.slots.find((s) => s.id === result.surface.slot);
  expect(slot).toMatchObject({
    part,
    substance: "interior:" + material,
    appearance: "interior:" + (material === "leather" ? "saddleLeather" : material + "Oil"),
  });
  expect(result.distance).toBeGreaterThan(0);
  return result.distance;
}

/**
 * @param table - Real committed tabletop. @param chair - One realized assigned member.
 * @returns Rays in World axes. The separate projections determine the table side
 * without looking up the chair's turn, front vector, assignment order or back parts.
 * A gap at least 6 cm and the outward approach leave room to probe 1 cm beyond
 * either end. The 704 mm chord crosses the broad padded area, off the seams.
 */
function sightline(table: Piece, chair: Piece) {
  const axes = ([0, 2] as const).filter(
    (i) => chair.bounds.max[i] < table.bounds.min[i] || chair.bounds.min[i] > table.bounds.max[i],
  );
  const [axis] = axes;
  if (axis === undefined || axes.length !== 1) throw Error("No unique table edge");
  const [x, floor, z] = chair.pose.position;
  const eye: Vec3 = [x + 0.011, floor + 0.704, z + 0.017];
  const end = (value: number): Vec3 =>
    axis === 0 ? [value, eye[1], eye[2]] : [eye[0], eye[1], value];
  const low = end(chair.bounds.min[axis] - 0.01),
    high = end(chair.bounds.max[axis] + 0.01);
  const positive = table.bounds.min[axis] > chair.bounds.max[axis];
  const gap = positive
    ? table.bounds.min[axis] - chair.bounds.max[axis]
    : chair.bounds.min[axis] - table.bounds.max[axis];
  expect(gap).toBeCloseTo(0.065, 4);
  const down: Vec3 = [eye[0], floor + 0.33, eye[2]];
  return { eye, down, axis, inward: positive ? high : low, outward: positive ? low : high };
}

it.each(["Face table", "Face away"] as const)(
  "reads the actual inner and outer finishes of all five seats after cold %s recovery",
  async (variant) => {
    const room = await readingFloor(variant);
    if (!room) throw Error("Unpublished reading room");
    const { table, chairs, scope, stamp } = room;
    const cast = createStaticOpticalRays(stamp, [scope], [table, ...chairs]);
    const ray = (from: Vec3, to: Vec3) => cast({ expected: stamp, from, to });
    const [x, y, z] = table.pose.position;
    // The same column sees the slab from above, not the exposed trestle
    // stretcher seen from below. The latter is absent on apron construction.
    const above: Vec3 = [x + 0.013, y + 1.3, z + 0.009];
    const below: Vec3 = [above[0], y + 0.04, above[2]];
    const slab = hits(ray(above, below), table, "top", "oak");
    expect(above[1] - slab - y).toBeCloseTo(0.76, 4);
    hits(ray(below, above), table, "stretcher", "oak");
    for (const [i, chair] of chairs.entries()) {
      const { eye, axis, down, inward, outward } = sightline(table, chair);
      const reversed = variant === "Face away" && i === 0;
      const back = reversed ? inward : outward;
      const open = reversed ? outward : inward;
      const inside = hits(ray(eye, back), chair, "backPad", "leather");
      const outside = hits(ray(back, eye), chair, "backPanel", i === 0 ? "walnut" : "oak");
      // Opposite outer interfaces are separated by real thickness, not two
      // labels attached to a single coplanar quad. The opposite side is open.
      expect(Math.abs(back[axis] - eye[axis]) - inside - outside).toBeGreaterThan(0.06);
      expect(ray(eye, open)).toEqual({ kind: "Clear", transmission: 1, crossings: 0 });
      const depth = hits(ray(eye, down), chair, "seatPad", "leather");
      expect(eye[1] - depth - chair.pose.position[1]).toBeCloseTo(0.46, 4);
    }
  },
  30000,
);

it("refuses stale pose evidence, a gap before the cushion, and a real lower-detail replacement", async () => {
  const room = await readingFloor("Face away");
  if (!room) throw Error("Unpublished reading room");
  const { table, chairs, scope, stamp, far } = room;
  const [accent, ...ordinary] = chairs;
  if (!accent) throw Error("Missing accent member");
  const { eye: from, down: to } = sightline(table, accent);
  const stock = [table, ...chairs];
  const cast = createStaticOpticalRays(stamp, [scope], stock);
  hits(cast({ expected: stamp, from, to }), accent, "seatPad", "leather");
  const changed = { ...stamp, snapshotEpoch: stamp.snapshotEpoch + 1 };
  expect(cast({ expected: changed, from, to })).toEqual({
    kind: "Unknown",
    reason: "StaleSnapshot",
  });
  // Both endpoints remain resident. Only a 1 mm intermediate band is absent.
  const partial = createStaticOpticalRays(
    changed,
    [
      { min: scope.min, max: [scope.max[0], 0.599, scope.max[2]] },
      { min: [scope.min[0], 0.6, scope.min[2]], max: scope.max },
    ],
    stock,
  );
  expect(partial({ expected: changed, from, to })).toEqual({
    kind: "Unknown",
    reason: "CoverageGap",
  });
  expect(far.built).toMatchObject({ level: 1, recipe: accent.prepared.digest });
  expect(() => createStaticOpticalRays(changed, [scope], [table, far, ...ordinary])).toThrow(
    "Optics requires exact reference LOD",
  );
}, 30000);

it("leaves no readable floor on mutually opposed hard directions for a single pair", async () => {
  expect(await readingFloor("conflict")).toBeUndefined();
}, 30000);
