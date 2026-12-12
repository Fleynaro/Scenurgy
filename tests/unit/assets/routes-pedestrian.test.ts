import { describe, expect, it } from "vitest";
import { checkJoin, routePort } from "@scenurgy/routes-pack/core";
import { planPedestrian } from "@scenurgy/routes-pack/pedestrian";

describe("Metric pedestrian corridor", () => {
  it("uses a sidewalk datum, not the road centre; preserves width and tangent through two joins", () => {
    const sidewalk = routePort(
      { origin: [-1.7, 4.2, -8], length: 8 },
      "end",
      1.65,
      "walk",
      "sidewalk",
    );
    const a = planPedestrian(
      { length: 7.5, bend: -31, endWidth: 2.9, rise: 0.25, crown: 28, rut: 12 },
      { from: sidewalk },
    );
    expect(checkJoin(sidewalk, a.ports[0])).toEqual({ ok: true });
    expect(a.rows[0]?.a.deck[0]).toEqual([-1.7 - 1.65 / 2, 4.2, 0]);
    const b = planPedestrian(
      { steps: 15, flight: 6, length: 13, rise: -2.7, bend: 39 },
      { from: a.ports[1] },
    );
    expect(checkJoin(a.ports[1], b.ports[0])).toEqual({ ok: true });
    expect(b.rows.at(-1)?.b.deck[0]?.[1]).toBeCloseTo(1.75);
    expect(() => planPedestrian({ width: 2.95 }, { from: a.ports[1] })).toThrow(/width/iu);
    expect(() => planPedestrian({}, { from: { ...sidewalk, surface: "road" } })).toThrow(
      /surface/iu,
    );
    expect(() => planPedestrian({}, { from: sidewalk, origin: [-1.7, 4.21, 0] })).toThrow(/gap/iu);
  });
  it("conserves arc length, elevations and real landings on 120 held-out ramps and stair runs", () => {
    for (let i = 0; i < 120; i++) {
      const steps = i % 3 === 0 ? 0 : 2 + (i % 21);
      const rise = (i % 2 === 0 ? 1 : -1) * (steps || 4) * 0.17;
      const length = 16 + (i % 7),
        bend = ((i * 37) % 165) - 82;
      const { rows, ports } = planPedestrian(
        {
          steps,
          rise,
          length,
          bend,
          width: 1 + (i % 10) * 0.1,
          endWidth: 2.5,
          flight: 7,
          landing: 1.3,
        },
        { origin: [i, -2, 4], heading: i * 19 - 90 },
      );
      expect(ports[1].center[1]).toBeCloseTo(-2 + rise);
      let jumps = 0,
        rests = 0;
      for (const [j, row] of rows.entries()) {
        const previous = rows[j - 1];
        if (steps && row.a.deck[0]?.[1] !== row.b.deck[0]?.[1]) throw new Error("Pitched tread");
        if (!previous) continue;
        if (row.a.t !== previous.b.t || row.a.underside !== previous.b.underside)
          throw new Error("Longitudinal crack");
        if (row.level === previous.level) continue;
        jumps++;
        if (row.part.startsWith("landing.") && row.level < steps) rests++;
        const y = (row.a.deck[0]?.[1] ?? NaN) - (previous.b.deck[0]?.[1] ?? NaN);
        if (!(Math.abs(y - rise / steps) < 1e-9)) throw new Error("Unequal riser heights");
      }
      expect(jumps).toBe(steps);
      expect(rests).toBe(steps ? Math.floor((steps - 1) / 7) : 0);
      expect(rows.reduce((sum, row) => sum + (row.b.t - row.a.t) * length, 0)).toBeCloseTo(length);
    }
  });
  it("keeps the two surveyed toes independent; never displaces the clear passage", () => {
    const { rows } = planPedestrian(
      {
        length: 6,
        width: 2,
        endWidth: 3,
        bend: 0,
        course: 0.5,
        leftShoulder: 0.7,
        rightShoulder: 0.4,
      },
      { leftGround: [-0.1, 0.3, -0.2], rightGround: [-0.3, -0.1] },
    );
    expect(rows[5]?.b.left.toe[1]).toBeCloseTo(0.3);
    expect(rows[5]?.b.right.toe[1]).toBeCloseTo(-0.2);
    expect(rows[5]?.b.width).toBeCloseTo(2.5);
  });
  it("rejects unresolved geometry and unsupported resource demands instead of dropping controls", () => {
    expect(() => planPedestrian({ steps: 10, rise: 0.13 })).toThrow(/riser/iu);
    expect(() => planPedestrian({ steps: 10, rise: 2, flight: 3, length: 5 })).toThrow(
      /landings/iu,
    );
    expect(() =>
      planPedestrian({ steps: 10, rise: 2, flight: 12, length: 4.1, width: 2.4, bend: 73 }),
    ).toThrow(/inner tread/iu);
    expect(() => planPedestrian({ steps: 0, rise: -8 })).toThrow(/grade/iu);
    expect(() => planPedestrian({ length: 3, bend: -160, rightShoulder: 1 })).toThrow(/radius/iu);
    expect(() =>
      planPedestrian({ length: 50, course: 0.15, width: 8, endWidth: 8, block: 0.2 }),
    ).toThrow(/budget/iu);
    expect(() => planPedestrian({}, { leftGround: [0] })).toThrow(/shoulder/iu);
    expect(() => planPedestrian({}, { origin: [100000, 0, 0] })).toThrow(/rebase/iu);
    expect(() => planPedestrian({ steps: 2.5 })).toThrow(/step/iu);
    expect(() => planPedestrian({ width: NaN })).toThrow();
  });
});
