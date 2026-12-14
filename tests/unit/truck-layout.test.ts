import { it, expect } from "vitest";
import { layout, place } from "@scenurgy/vehicles-pack/trucks/layout";
import { parameters, defaults, fields } from "@scenurgy/vehicles-pack/trucks/parameters";

it("admits unique, bounded truck controls without hidden coercions", () => {
  expect(new Set(fields.map((f) => f.key)).size).toBe(fields.length);
  expect(fields.length).toBeGreaterThan(180);
  expect(parameters(defaults)).toEqual(defaults);
  for (const field of fields)
    for (const condition of field.visibleWhen ?? [])
      for (const [key, values] of Object.entries(condition))
        for (const value of values) parameters({ [key]: value });
  for (const bad of [
    { axles: 2.5 },
    { cabLength: 2.371 },
    { truck: 0 },
    { width: NaN },
    { cargo: "cars!" },
    { dual: 1 },
    { design: "trucks:future" },
  ])
    expect(() => parameters(bad)).toThrow();
});
it("fits 256 independent wheel, body, berth and opposing articulation extremes", () => {
  for (let i = 0; i < 256; i++) {
    const p = parameters({
      width: i & 1 ? 4 : 1.6,
      radius: i & 2 ? 0.76 : 0.32,
      tyreWidth: 0.46,
      cabStyle: "vintage",
      hoodLength: 2.4,
      cabLength: 1.7,
      doors: "four",
      sleeper: true,
      bodyKind: i & 4 ? "dump" : "none",
      bodyLength: 1.8,
      bodyHeight: 3.8,
      axles: 2 + (i % 4),
      steerAxles: i & 8 ? 2 : 1,
      drivenAxles: 1,
      liftAxle: true,
      trailerCount: 2,
      trailerLength: 3,
      trailerAxles: 1 + ((i >> 4) % 4),
      trailerBody: i & 32 ? "dump" : "reefer",
      dumpTilt: 45,
      secondBody: "crane",
      secondLength: 3,
      secondAxles: 4,
      hitchGap: 0.65,
      trailerRadius: i & 16 ? 0.76 : 0.32,
      trailerAngle: i & 64 ? 32 : -32,
      secondAngle: i & 128 ? 32 : -32,
    });
    const units = layout(p);
    expect(units).toHaveLength(3);
    for (const d of units) {
      const prev = units[d.index - 1];
      if (prev) {
        const pin = place(d, [0, 0, d.pin]),
          socket = place(prev, [0, 0, prev.socket]);
        expect(pin[0]).toBeCloseTo(socket[0], 10);
        expect(pin[2]).toBeCloseTo(socket[2], 10);
        for (const side of [-1, 1]) {
          const corner = place(d, [(side * d.bodyWidth) / 2, 0, 0]);
          const advance =
            (corner[0] - socket[0]) * Math.sin(prev.yaw) +
            (corner[2] - socket[2]) * Math.cos(prev.yaw);
          if (d.coupling === "semi") expect(advance + prev.cabLength).toBeLessThan(-prev.socket);
          else
            expect(advance).toBeLessThan(
              prev.bodyKind === "dump" ? -prev.bodyHeight * Math.SQRT1_2 : 0,
            );
        }
      } else {
        expect(d.cabLength - d.hood).toBeGreaterThanOrEqual(3.19999);
        expect(d.bodyFront).toBeLessThan(-d.cabLength);
      }
      for (const [j, axle] of d.axles.entries()) {
        expect(axle.z + d.radius).toBeLessThan(0);
        expect(axle.z - d.radius).toBeGreaterThan(-d.length);
        expect(d.deck).toBeGreaterThan(d.radius * 2 + axle.lift);
        if (axle.lift) expect(axle.drive || axle.steer).toBe(false);
        const prior = d.axles[j - 1];
        if (prior) expect(prior.z - axle.z).toBeGreaterThan(2 * d.radius);
      }
    }
  }
});
