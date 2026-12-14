import { expect, it } from "vitest";
import { layout } from "@scenurgy/vehicles-pack/motorcycles/layout";
import {
  fields,
  defaults,
  parameters,
  design,
} from "@scenurgy/vehicles-pack/motorcycles/parameters";

/** @param seed - Independent index; the first two probe opposite domain
 * corners. @returns A complete assignment without consulting the showroom. */
function sample(seed: number) {
  let state = seed;
  return parameters(
    Object.fromEntries(
      fields.map((f) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const k = seed === 0 ? 0 : seed === 1 ? 1 : state / 2 ** 32;
        if (f.kind === "toggle") return [f.key, k >= 0.5];
        if (f.kind === "select")
          return [f.key, f.options[Math.round(k * (f.options.length - 1))]?.value];
        if (f.kind !== "range") throw Error("Unexpected field");
        return [
          f.key,
          Number((f.min + f.step * Math.round((k * (f.max - f.min)) / f.step)).toFixed(6)),
        ];
      }),
    ),
  );
}

it("reserves distinct wheel, engine, headstock and sidecar datums without any style name", () => {
  for (let i = 0; i < 256; i++) {
    const p = sample(i),
      d = layout(p);
    expect(d.pitch).toBeGreaterThanOrEqual(p.wheelbase);
    expect(d.front.at[2] - d.rear.at[2]).toBeCloseTo(d.pitch, 10);
    expect(d.front.at[2] - d.front.r - d.rear.at[2] - d.rear.r).toBeGreaterThan(0.479999);
    expect(d.crank).toBeGreaterThan(d.back);
    expect(d.crank).toBeLessThan(d.ahead);
    expect(d.crown).toBeGreaterThan(2 * d.front.r + d.gap);
    expect(d.neck).toBeGreaterThan(0.159999);
    expect((Math.atan2(d.front.at[2] - d.neck, d.crown - d.front.r) * 180) / Math.PI).toBeCloseTo(
      p.rake,
      9,
    );
    expect(d.seat).toBeGreaterThan(2 * d.rear.r + d.gap);
    expect(d.seatBack - d.tail).toBeGreaterThan(p.passenger ? 0.24499 : 0.07499);
    expect(d.tankFront - d.tankBack).toBeGreaterThan(0.23999);
    expect(!!d.third).toBe(p.sidecar !== "none");
    if (d.third) {
      expect(Math.sign(d.third.at[0])).toBe(p.sidecar === "left" ? -1 : 1);
      expect(Math.abs(d.third.at[0] - d.podX) - d.third.w).toBeGreaterThan(p.podWidth / 2);
      if (p.luggage !== "none")
        expect(Math.abs(d.podX) - p.podWidth / 2).toBeGreaterThan(d.luggage + p.caseWidth);
    }
    for (const w of [d.front, d.rear, d.third])
      if (w) {
        expect(w.at[1] - w.r).toBe(0);
        expect(w.r).toBeGreaterThan(w.rim);
        expect(w.leg).toBeGreaterThan(w.w + 0.04);
      }
  }
});

it("shares one schema across sparse inputs, conditional fields and pinned controls", () => {
  expect(fields.length).toBeGreaterThan(100);
  expect(new Set(fields.map((f) => f.key)).size).toBe(fields.length);
  expect(parameters({ design })).toEqual(defaults);
  expect(parameters({ ...defaults })).toEqual(defaults);
  for (const field of fields)
    for (const clause of field.visibleWhen ?? [])
      for (const [k, values] of Object.entries(clause))
        for (const value of values)
          expect(parameters({ [k]: value })).toMatchObject({ [k]: value });
  for (const bad of [
    null,
    [],
    { wheelbase: Infinity },
    { scale: 0 },
    { rake: NaN },
    { frontRadius: 0.253 },
    { spokes: 4.3 },
    { drive: "jet" },
    { paint: 0x1000000 },
    { powered: 1 },
    { constructor: "x" },
    { design: "other:pin" },
    { preset: "Sport" },
  ])
    expect(() => parameters(bad)).toThrow();
});
