import { Pen, fabricate } from "@scenurgy/vehicles-pack/trains";
import { expect, it } from "vitest";
import { planTrain } from "@scenurgy/vehicles-pack/trains/formation";
import { place } from "@scenurgy/vehicles-pack/trains/track";
it("expands blocks with isolated exceptions, rigid attachments and mixed LOD", () => {
  const cars = planTrain({
    alignment: "serpentine",
    groups: [
      { cars: [{ kind: "diesel" }] },
      {
        repeat: 2,
        cars: [
          { kind: "retro", overrides: { length: 15, bodyPaint: 45 } },
          { kind: "tank", level: 2 },
        ],
      },
      { cars: [{ kind: "emu", reverse: true }] },
    ],
  });
  expect(cars.map((c) => c.p.kind)).toEqual(["diesel", "retro", "tank", "retro", "tank", "emu"]);
  expect(cars[2]?.p.bodyPaint).not.toBe(45);
  expect(cars[2]?.level).toBe(2);
  for (const [i, c] of cars.entries()) {
    const next = cars[i + 1];
    if (!next || !c.next) continue;
    const end = place(next, [0, 0, ((next.reverse ? -1 : 1) * next.length) / 2]);
    const joint = place(c, c.next.origin);
    expect(Math.hypot(end[0] - joint[0], end[2] - joint[2])).toBeLessThan(1e-7);
  }
});
it("derives steam tenders, centres cars and fits dense axle groups without crossing wheel rims", () => {
  const plan = planTrain({
    kind: "steam",
    heads: 2,
    tender: true,
    groupA: "sleeper",
    countA: 2,
    groupB: "diner",
    repeats: 5,
    tail: "retro",
    bogies: 4,
    axles: 4,
    wheelDiameter: 1.25,
  });
  expect(plan).toHaveLength(20);
  expect(plan[3]?.p.kind).toBe("tender");
  for (const car of plan) {
    expect(car.pitch).toBeGreaterThanOrEqual(car.diameter + 0.05999);
    expect(car.pivot + (car.wheelbase + car.diameter) / 2).toBeLessThan(car.length / 2);
  }
  expect(() => planTrain({ groupA: "tank", countA: 16, repeats: 4 })).toThrow();
  expect(() => planTrain({ groups: [{ cars: [] }] })).toThrow();
  expect(() =>
    planTrain({ groups: [{ cars: [{ kind: "tank", overrides: { width: 99 } }] }] }),
  ).toThrow();
  expect(() =>
    planTrain({
      path: {
        kind: "path",
        vertices: [
          [0, 0],
          [0, -2],
        ],
      },
    }),
  ).toThrow();
});

it("seats all four footplate corners on turning, reversed cars with unequal floors", () => {
  // Test against each car's actual beam plane, independently of the
  // connection frame. A beam between centres alone misses both corners.
  for (const reverse of [true, false]) {
    const [a, b] = planTrain({
      alignment: reverse ? "right" : "left",
      curveRadius: 65,
      gangway: "bellows",
      gangwayWidth: 1.4,
      groups: [
        {
          cars: [
            { kind: "coach", reverse, overrides: { length: 18, deck: 1.45 } },
            { kind: "sleeper", reverse: !reverse, overrides: { length: 21, deck: 1.2 } },
          ],
        },
      ],
    });
    if (!a || !b) throw Error("Missing join");
    const name = a.id + (reverse ? ".front" : ".back") + ".bridge.";
    for (const level of [0, 1, 2]) {
      const points: number[][] = [];
      for (const draw of new Pen(level).render(fabricate(a)) ?? []) {
        for (const range of draw.surfaces) {
          if (!range.slot.startsWith(name)) continue;
          for (const idx of draw.indices.subarray(
            range.firstIndex,
            range.firstIndex + range.indexCount,
          ))
            points.push(Array.from(draw.positions.subarray(idx * 3, idx * 3 + 3)));
        }
      }
      for (const car of [a, b])
        for (const s of [-1, 1]) {
          const [x, y, z] = place(car, [
            s * 0.7 * 0.965,
            car.deck,
            ((reverse ? 1 : -1) * car.length) / 2,
          ]);
          const errors = points.map(([u = 0, v = 0, w = 0]) => Math.hypot(u - x, v - y, w - z));
          expect(Math.min(...errors)).toBeLessThan(0.00001);
        }
    }
  }
});
