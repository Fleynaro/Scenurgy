import { expect, it } from "vitest";
import { defaults, fields, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import { layout } from "@scenurgy/vehicles-pack/automobiles/layout";
it("keeps one closed road-car schema across partial inputs, storage and the editor", () => {
  expect(parameters({})).toEqual(defaults);
  expect(Object.keys(defaults)).toEqual(fields.map((f) => f.key));
  for (const p of [
    { axles: 3 },
    { design: "unknown" },
    { power: true },
    { powered: 0 },
    { width: 2.003 },
    { clearance: 0 },
    { lights: "candle" },
    { spokes: 5.5 },
    { paint: 0x1000000 },
    { body: "__proto__" },
    { constructor: "fake" },
    { bias: NaN },
  ])
    expect(() => parameters(p)).toThrow();
  expect(parameters({ powered: false, paint: 0 }).paint).toBe(0);
});
it("reserves real wheel openings and roof space for short and tall refits", () => {
  const body = fields.find((f) => f.key === "body");
  if (body?.kind !== "select") throw Error("Missing body styles");
  for (const { value } of body.options)
    for (const extreme of [0, 100])
      for (const height of [1.17, 2.24])
        for (const length of [3.5, 5.8]) {
          const p = parameters({
            body: value,
            height,
            length,
            hoodLength: extreme,
            width: 1.58,
            bias: extreme,
            boxiness: extreme,
            wheelbase: 68,
            wheelSize: 100,
            tyreWidth: 345,
            clearance: 350,
            windscreen: 100,
            rearSlope: 100,
          });
          const d = layout(p);
          expect(d.r).toBeGreaterThanOrEqual(0.27);
          expect(d.rim).toBeLessThan(d.r);
          expect(d.roofFront - d.roofRear).toBeGreaterThan(0.719);
          expect(d.frontBase - d.rearBase).toBeGreaterThan(1.499);
          expect(d.track + d.tyre / 2).toBeLessThan(d.half);
          for (const axle of [d.front, d.rear]) {
            expect(d.shoulder(axle)).toBeGreaterThan(2 * d.r + d.gap);
            expect(Math.abs(d.end(Math.sign(axle), 1, 0)[2]) - Math.abs(axle)).toBeGreaterThan(
              d.r + d.gap - 0.012,
            );
          }
        }
});
