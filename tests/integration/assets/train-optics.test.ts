import { expect, it } from "vitest";
import { axisHit, draws, type Draw } from "./starship-probes";
import { fixture } from "./train-fixture";

it("picks through the glazing of each repeated coach to the first opaque surface", async () => {
  const { prepare, build } = await fixture();
  // Two identical 12 m cars run from Z=0 towards −Z, separated by 500 mm.
  // Two 1 m entrances and two 210 mm end posts leave a 9.58 m saloon.
  // Seven panes and fifteen longitudinal seats put the fourth pane and
  // eighth seat on its centreline. These probes use no implementation poses.
  const pins = {
    kind: "coach",
    heads: 2,
    length: 12,
    gap: 0.5,
    width: 3,
    deck: 1.25,
    height: 3,
    coachDoors: 2,
    doorSpacing: "ends",
    coachDoorWidth: 1,
    windowPitch: 1.4,
    windowDividers: "centre",
    windowHeight: 100,
    windowSill: 0,
    coachSeats: "longitudinal",
    seatPitch: 1.07,
    seatHeight: 100,
    livery: "solid",
    tint: 37,
  };
  const cars = [await prepare({ ...pins, member: 0 }), await prepare({ ...pins, member: 1 })];
  const slots = cars.flatMap((c) => c.construction.slots);
  const types = new Map<string, string>(
    cars.flatMap((c) => c.construction.parts.map((p) => [p.id, p.type] as const)),
  );
  for (const level of [0, 1, 2]) {
    // Trace against every indexed triangle from both residents, including
    // the opposite wall. A hidden backing sheet would intercept the ray.
    const runs: Draw[] = [];
    for (const car of cars) runs.push(...draws(car, await build(car, level)));
    for (const [i, centre] of [-6, -18.5].entries()) {
      const root = "train.car" + String(i) + ".coach";
      const wall = root + ".right.wall1";
      const pane = wall + ".w3";
      const seat = root + ".saloon0.bay1.r7.s0";
      const z = centre + 0.085;
      const outside = axisHit(runs, 2.21, z, 0, 1);
      expect(outside).toMatchObject({ part: pane, appearance: "trains:finish-glass" });
      expect(outside?.height).toBeCloseTo(1.484, 5);
      expect(types.get(pane)).toBe("trains:CoachWindow");
      expect(slots.find((s) => s.part === pane)?.optical).toEqual({
        kind: "transmissive",
        transmittance: 0.63,
      });

      // Continue 1 mm inside the first hit. When the seat is absent in
      // the far representation the ray must reach the opposite pane.
      const next = axisHit(runs, 2.21, z, 0, 1, 1.483);
      if (level === 2) {
        expect(next?.part).toBe(root + ".left.wall1.w3");
        expect(next?.height).toBeCloseTo(-1.484, 5);
      } else {
        expect(next).toMatchObject({ part: seat, appearance: "trains:finish-seat" });
        expect(types.get(seat)).toBe("trains:Seat");
        expect(slots.find((s) => s.part === seat)?.optical.kind).toBe("opaque");
      }

      // Move to the central bar, then down to the painted metal waist.
      const bar = axisHit(runs, 2.21, centre, 0, 1);
      expect(bar?.part).toBe(level === 2 ? pane : pane + ".post");
      const lower = axisHit(runs, 1.51, z, 0, 1);
      expect(lower).toMatchObject({ part: wall, appearance: "trains:finish-body" });
      expect(lower?.height).toBeCloseTo(1.5, 5);
      const paint = slots.find((s) => s.part === wall && s.appearance === lower?.appearance);
      expect(paint).toMatchObject({
        substance: "trains:Metal",
        optical: { kind: "opaque" },
      });
    }
  }
}, 60000);
