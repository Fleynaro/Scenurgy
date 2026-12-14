import { expect, it } from "vitest";
// The integration probe reads private manufacturing ranges. No runtime pack consumer imports them.
/* eslint-disable no-restricted-imports */
import { cabin } from "../../../asset-packs/vehicles/automobiles/cabin";
import {
  defaultCabinDetail,
  readCabinDetail,
  type CabinDetail,
} from "../../../asset-packs/vehicles/automobiles/cabin-interior";
import { Car, Pen } from "../../../asset-packs/vehicles/automobiles/mesh";
/* eslint-enable no-restricted-imports */
import { defaults, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import gallery from "@scenurgy/vehicles-pack/gallery";

const root = "cabin.interior";

it("strictly reads preview cabin controls without admitting them into signed parameters", () => {
  expect(readCabinDetail({})).toEqual(defaultCabinDetail);
  expect(
    readCabinDetail({
      cabinDetails: false,
      seatBolster: 0,
      consoleHeight: 100,
      cockpitDisplay: "analog",
    }),
  ).toEqual({
    cabinDetails: false,
    seatBolster: 0,
    consoleHeight: 100,
    cockpitDisplay: "analog",
  });
  for (const invalid of [
    { cabinDetails: 1 },
    { seatBolster: 100.1 },
    { consoleHeight: -1 },
    { consoleHeight: 52.5 },
    { cockpitDisplay: "invisible" },
  ])
    expect(() => readCabinDetail(invalid)).toThrow("Invalid cabin detail value");
  expect(() => parameters({ cabinDetails: true })).toThrow("Invalid road car parameter");
});

it("preserves the entire legacy cabin when detail is omitted or off", () => {
  const targets = [undefined, { ...defaultCabinDetail, cabinDetails: false }];
  const draws = targets.map((detail) => {
    const car = new Car(defaults);
    cabin(car, detail);
    expect(car.parts.every((part) => !part.id.startsWith(root))).toBe(true);
    return [0, 1, 2].map((level) => new Pen(level).render(car.parts));
  });
  expect(draws[0]).toEqual(draws[1]);
});

it("emits stable, bounded, finite detail across showroom shapes and independent extremes", () => {
  const cases = [
    ...(gallery.find((card) => card.id === "modern-car")?.presets ?? []).map(({ values }) =>
      parameters(Object.fromEntries(Object.keys(defaults).map((key) => [key, values[key]]))),
    ),
    {
      ...defaults,
      body: "coupe",
      length: 3.5,
      width: 1.58,
      height: 1.17,
      doors: "two",
      windscreen: 100,
      roofNarrowing: 100,
    },
    {
      ...defaults,
      body: "van",
      length: 5.8,
      width: 2.18,
      height: 2.24,
      doors: "four",
      windscreen: 0,
      roofNarrowing: 0,
    },
  ] as const;
  for (const p of cases) {
    const car = new Car(p);
    cabin(car, { ...defaultCabinDetail, seatBolster: 100, consoleHeight: 100 });
    const parts = car.parts.filter(({ id }) => id.startsWith(root));
    const ids = new Set(car.parts.map(({ id }) => id));
    expect(ids.size).toBe(car.parts.length);
    expect(parts.some(({ id }) => id === root + ".frontLeft")).toBe(true);
    expect(parts.some(({ id }) => id === root + ".rearLeft")).toBe(
      p.doors !== "two" && car.d.frontBase - car.d.rearBase >= 1.94,
    );
    let count = Infinity;
    for (const level of [0, 1, 2]) {
      const draws = new Pen(level).render(parts);
      const n = draws.reduce((total, m) => total + m.indices.length / 3, 0);
      expect(n).toBeLessThan(count);
      expect(n).toBeLessThan(level === 0 ? 2400 : 650);
      if (level === 2) expect(n).toBe(0);
      count = n;
      for (const { positions, normals, indices, surfaces } of draws) {
        expect(indices.every((i) => i < positions.length / 3)).toBe(true);
        expect(normals.every(Number.isFinite)).toBe(true);
        for (let i = 0; i < positions.length; i += 3) {
          const [x = NaN, y = NaN, z = NaN] = positions.subarray(i, i + 3);
          if (
            !(
              Math.abs(x) <= car.d.glassWidth &&
              y >= car.d.belt - 0.171 &&
              y < p.height &&
              z >= car.d.rearBase - 0.001 &&
              z <= car.d.frontBase
            )
          )
            throw Error(
              "Interior outside the closed tub: " +
                JSON.stringify({ kind: p.body, x, y, z, width: car.d.glassWidth }),
            );
        }
        for (const { slot, indexCount } of surfaces) {
          expect(slot.startsWith(root + ".")).toBe(true);
          expect(indexCount).toBeGreaterThan(0);
          const id = slot.slice(0, slot.lastIndexOf("."));
          expect(ids.has(id)).toBe(true);
          expect(ids.has(id.slice(0, id.lastIndexOf(".")))).toBe(true);
        }
      }
    }
  }
});

it("keeps the styling controls independent and local to the generated parts", () => {
  function build(detail: CabinDetail) {
    const car = new Car(defaults);
    cabin(car, detail);
    return car.parts.filter(({ id }) => id.startsWith(root));
  }
  const flat = build({
    ...defaultCabinDetail,
    seatBolster: 0,
    consoleHeight: 0,
    cockpitDisplay: "analog",
  });
  const tall = build({
    ...defaultCabinDetail,
    seatBolster: 100,
    consoleHeight: 100,
    cockpitDisplay: "digital",
  });
  expect(tall.find(({ id }) => id === root + ".console")?.at[1]).toBeGreaterThan(
    flat.find(({ id }) => id === root + ".console")?.at[1] ?? Infinity,
  );
  expect(flat.some(({ type }) => type === "InstrumentDial")).toBe(true);
  expect(flat.some(({ id }) => id.endsWith(".cluster.display"))).toBe(false);
  expect(tall.some(({ type }) => type === "InstrumentDial")).toBe(false);
  expect(tall.some(({ id }) => id.endsWith(".cluster.display"))).toBe(true);
  expect(flat.some(({ id }) => id.endsWith("Bolster"))).toBe(false);
  expect(tall.some(({ id }) => id.endsWith("Bolster"))).toBe(true);
  expect(flat.find(({ id }) => id === root + ".frontLeft")?.at).toEqual(
    tall.find(({ id }) => id === root + ".frontLeft")?.at,
  );
});
