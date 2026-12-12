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
