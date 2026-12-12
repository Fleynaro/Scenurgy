import { expect, it } from "vitest";
import { defaults, fields, layout, parameters } from "@scenurgy/vehicles-pack/ships";

it("keeps the ordered inspector and strict sparse codec in lockstep", () => {
  expect(fields.map((f) => f.key)).toEqual(Object.keys(defaults));
  expect(parameters(defaults)).toEqual(defaults);
  for (const arg of [
    null,
    [],
    { doorWidth: "1" },
    { length: 7.011 },
    { beam: Infinity },
    { interior: 0 },
    { rig: "boat" },
    { design: "old" },
    { length: 421 },
    { prototype: 1 },
  ])
    expect(() => parameters(arg)).toThrow();
});

it("sweeps independent transoms, stem rakes, scales and hull groupings without crossed lofts", () => {
  for (let i = 0; i < 120; i++) {
    const p = parameters({
      hulls: ["mono", "catamaran", "trimaran"][i % 3],
      section: ["deepV", "flat", "round", "hardChine"][i % 4],
      stem: ["scow", "reverse", "plumb", "clipper"][Math.floor(i / 3) % 4],
      length: 15 + 3 * i,
      beam: 5 + (i % 43),
      transom: 3 + (i % 98),
      bowWidth: 1 + (i % 94),
      flare: i % 36,
      floatWidth: 12 + (i % 28),
    });
    const d = layout(p);
    for (const f of d.floats) {
      let prev = -Infinity;
      for (let j = 0; j <= 20; j++) {
        const t = j / 20;
        const [x, , z] = d.skin(t, -p.draft, f, 1);
        if (!(z > prev && x > f.x && x <= p.beam / 2)) throw Error("Inverted keel at " + String(i));
        prev = z;
        const left = d.skin(t, d.top(t), f, -1),
          right = d.skin(t, d.top(t), f, 1);
        if (Math.abs((left[0] + right[0]) / 2 - f.x) > 1e-9 || left[0] >= right[0])
          throw Error("Lost handedness");
      }
    }
    expect(d.aft - d.landing).toBeGreaterThanOrEqual(-0.4 * p.length - 1e-10);
    expect(d.fore + d.landing).toBeLessThanOrEqual(0.4 * p.length + 1e-10);
    expect(d.span / 2).toBeLessThanOrEqual(
      Math.min(d.edge(d.station(d.aft)), d.edge(d.station(d.fore))),
    );
  }
});

it("keeps the through route on a mixed wing-assisted freight trimaran, rejects impossible pins", () => {
  const d = layout(
    parameters({
      hulls: "trimaran",
      rig: "wing",
      cargo: "containers",
      entrance: "through",
      doorBias: 72,
    }),
  );
  expect(d.floats.length).toBe(3);
  expect(d.workA).toBeGreaterThanOrEqual(d.fore + d.landing);
  expect(d.doorX).toBeGreaterThan(0);
  for (const pins of [
    { decks: 0 },
    { beam: 2, doorWidth: 2.4 },
    { doorHeight: 2.6 },
    { houseLength: 12, length: 6 },
    { houseLength: 68, length: 8 },
  ])
    expect(() => layout(parameters(pins))).toThrow();
  expect(layout(parameters({ interior: false, decks: 0, beam: 2, length: 6 })).floats).toHaveLength(
    1,
  );
});
