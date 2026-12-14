import { expect, it } from "vitest";
import { fabricate, parameters, Pen, planTrain } from "@scenurgy/vehicles-pack/trains";
import type { Car, TrainRequest } from "@scenurgy/vehicles-pack/trains";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** @param request - A public sparse formation, including local overrides.
 * @returns First car's fabrication in its solved frame. */
function body(request: TrainRequest) {
  const [member] = planTrain(request);
  if (!member) throw Error("Missing member");
  const [car] = fabricate(member);
  if (!car) throw Error("Missing body");
  return car;
}

/** @param car - One car at the origin of the straight survey.
 * @param batches - Actual draws with per-primitive bindings.
 * @param local - A car-local probe. @param axis - 0 across, 1 up, 2 along.
 * @param tolerance - Allowed contact error, metres.
 * @returns Slots within a short interval on an axis-aligned line through
 * the probe. Solve two-dimensional barycentrics in the orthogonal plane.
 * Unlike a bounds test this excludes a metal sheet surrounding a real hole. */
function hits(
  car: Car,
  batches: readonly GeometryBatch[],
  local: Vec3,
  axis: 0 | 1 | 2,
  tolerance: number,
) {
  expect(car.d.yaw).toBeCloseTo(0);
  const x = axis === 0 ? 1 : 0,
    y = axis === 2 ? 1 : 2;
  const u = local[x] + car.d.origin[x],
    v = local[y] + car.d.origin[y],
    w = local[axis] + car.d.origin[axis];
  const slots = new Set<string>();
  for (const { positions, indices, surfaces } of batches)
    for (const range of surfaces) {
      if (!range.slot.includes(".coach.")) continue;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = 3 * (indices[i] ?? NaN),
          b = 3 * (indices[i + 1] ?? NaN),
          c = 3 * (indices[i + 2] ?? NaN);
        const sx = positions[a + x] ?? NaN,
          sy = positions[a + y] ?? NaN;
        const bx = (positions[b + x] ?? NaN) - sx,
          by = (positions[b + y] ?? NaN) - sy;
        const cx = (positions[c + x] ?? NaN) - sx,
          cy = (positions[c + y] ?? NaN) - sy;
        const det = bx * cy - by * cx;
        if (Math.abs(det) < 1e-12) continue;
        const q = ((u - sx) * cy - (v - sy) * cx) / det;
        const r = ((v - sy) * bx - (u - sx) * by) / det;
        if (q < -1e-6 || r < -1e-6 || q + r > 1.000001) continue;
        const coordinate =
          (1 - q - r) * (positions[a + axis] ?? NaN) +
          q * (positions[b + axis] ?? NaN) +
          r * (positions[c + axis] ?? NaN);
        if (Math.abs(coordinate - w) < tolerance) slots.add(range.slot);
      }
    }
  return [...slots];
}

it("cuts actual side and door apertures at all levels and lands seat pins on upholstery", () => {
  const car = body({
    kind: "coach",
    length: 18,
    windowRound: 91,
    doorLeaves: "double",
    doorGlazing: "full",
    seatDirection: "facing",
  });
  const panes = car.parts.filter(
    (part) =>
      part.id.startsWith("coach.right.") &&
      (part.type === "DoorGlass" || part.type === "CoachWindow"),
  );
  expect(new Set(panes.map((p) => p.type)).size).toBe(2);
  const before = JSON.stringify(car.ports);
  const costs: number[] = [];
  for (const level of [0, 1, 2]) {
    const draws = new Pen(level).render([car]);
    if (!draws) throw Error("Missing carriage batches");
    costs.push(draws.reduce((sum, b) => sum + b.indices.length, 0));
    for (const pane of panes) {
      // Offset slightly from the fan's pole so the ray hits a triangle
      // interior. Both a backing wall and a missing pane fail this oracle.
      const [x, y, z] = pane.at;
      expect(hits(car, draws, [x, y + 0.012, z + 0.018], 0, 0.035)).toEqual([
        car.d.id + "." + pane.id + ".glass",
      ]);
    }
    const seat = car.ports.find((p) => p.role === "seat" && p.id.startsWith("coach.saloon"));
    if (!seat) throw Error("Expected seat port");
    expect(hits(car, draws, seat.at, 1, 0.0001)).toEqual(
      level < 2 ? [car.d.id + "." + seat.id + ".seat"] : [],
    );
    const lamp = car.parts.find((p) => p.id === "coach.aft.left");
    if (!lamp) throw Error("Missing end marker");
    // The inner wall must be opaque, with no coplanar back plate showing
    // through from the opposite side. At the front face only the lens is hit.
    const [x, y, z] = lamp.at;
    expect(hits(car, draws, [x + 0.012, y, z], 2, 0.001)).toEqual([car.d.id + ".coach.aft.body"]);
    expect(hits(car, draws, [x + 0.012, y, z - 0.038], 2, 0.001)).toEqual(
      level < 2 ? [car.d.id + "." + lamp.id + ".red"] : [],
    );
    expect(JSON.stringify(car.ports)).toBe(before);
  }
  expect(costs[0]).toBeGreaterThan(costs[1] ?? Infinity);
  expect(costs[1]).toBeGreaterThan(costs[2] ?? Infinity);
});

it("reserves complete stair flights and keeps seats clear of boarding intervals", () => {
  for (const length of [10, 30]) {
    const car = body({
      kind: "doubleDeck",
      length,
      coachDoors: 6,
      coachDoorWidth: 2.15,
      upperDeckHeight: 100,
      coachSeats: "single",
      stairSide: "left",
      seatPitch: 1.7,
    });
    const deck = car.parts.find((p) => p.id === "coach.saloon1.floor");
    const steps = car.parts.filter((p) => p.type === "StairTread");
    const first = steps.at(0),
      last = steps.at(-1);
    if (!deck || !first || !last) throw Error("Missing structural stair");
    expect(last.at[1] + 0.034).toBeCloseTo(deck.at[1] + 0.045, 7);
    expect(last.at[2] - first.at[2]).toBeGreaterThan(2.15);
    const doors = car.parts.filter((p) => p.type === "Vestibule" && p.at[0] > 0);
    expect(doors.length).toBe(length === 30 ? 6 : 2);
    const pins = car.ports.filter((p) => p.role === "seat" && p.at[1] < deck.at[1]);
    for (const door of doors)
      for (const point of [...steps, ...pins])
        expect(Math.abs(door.at[2] - point.at[2])).toBeGreaterThan(2.15 / 2);
  }
});

it("keeps orientation, cabin and accommodation independent of names and order", () => {
  const cars = planTrain({
    groups: [
      {
        cars: [
          {
            kind: "express",
            reverse: true,
            overrides: {
              length: 10,
              unitNose: "needle",
              unitGlass: "triple",
              coachDoors: 6,
              coachDoorWidth: 2.15,
            },
          },
          { kind: "express", overrides: { seatPitch: 1.7 } },
          { kind: "baggage", overrides: { baggageRacks: 0 } },
          { kind: "sleeper", overrides: { berthCount: "two" } },
          { kind: "diner", overrides: { dinerCounter: false } },
          { kind: "tram", reverse: true },
        ],
      },
    ],
  });
  const units = cars.map((m) => fabricate(m)[0]);
  const count = (index: number, type: string) =>
    units[index]?.parts.filter((p) => p.type === type).length;
  expect(count(0, "Windscreen")).toBe(3);
  expect(count(0, "Vestibule")).toBe(2);
  expect(count(1, "Windscreen")).toBe(0);
  expect(count(1, "Seat")).toBeGreaterThan(0);
  expect(count(2, "LuggageRack")).toBe(0);
  expect(units[2]?.ports.some((p) => p.role === "seat")).toBe(false);
  expect(count(3, "Berth")).toBeGreaterThan(0);
  expect(count(3, "BerthLadder")).toBe(0);
  expect(count(4, "DiningTable")).toBeGreaterThan(0);
  expect(count(4, "ServiceCounter")).toBe(0);
  expect(count(5, "Windscreen")).toBe(1);
  expect(() => parameters({ coachDoors: 7 })).toThrow();
});
