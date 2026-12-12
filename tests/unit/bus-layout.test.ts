import { parameters, defaults, fields } from "@scenurgy/vehicles-pack/buses/parameters";
import { it, expect } from "vitest";
import { layout, place } from "@scenurgy/vehicles-pack/buses/layout";
import { platformGroups, type Platform } from "@scenurgy/vehicles-pack/buses/platform";

/** @param i - Replayable sample number.
 * @returns Legal but unrelated choices, deliberately including the editor
 * boundaries. A tiny fixed integer mixer keeps this oracle seed-independent. */
function sample(i: number): Platform {
  let n = i;
  const fields = {
    ...platformGroups["Body envelope"],
    ...platformGroups.Entrances,
    ...platformGroups["Axles and ride"],
    ...platformGroups.Articulation,
  };
  const entries = Object.entries(fields);
  return Object.fromEntries(
    entries.map(([k, f]) => {
      n = (Math.imul(1664525, n) + 1013904223) >>> 0;
      const x = n / 2 ** 32;
      if (i === 0) return [k, f.initial];
      if (f.kind === "toggle") return [k, x < 0.5];
      if (f.kind === "select") return [k, f.options[Math.floor(x * f.options.length)]?.value];
      return [
        k,
        i === 1
          ? f.max
          : i === 2
            ? f.min
            : f.min + f.step * Math.round((x * (f.max - f.min)) / f.step),
      ];
    }),
  ) as Platform;
}

it("keeps wheel arches, driving station, entries and consecutive decks disjoint", () => {
  for (let i = 0; i < 160; i++) {
    const p = sample(i),
      units = layout(p);
    expect(units.length).toBe(p.sections);
    expect(new Set(units.flatMap((u) => u.doors.map((d) => d.side))).size).toBe(
      p.doorSide === "both" ? 2 : 1,
    );
    for (const [k, d] of units.entries()) {
      for (const [a, z] of d.axles.entries()) {
        const next = d.axles[a + 1];
        if (next !== undefined) expect(z - next).toBeGreaterThan(2 * d.arch);
        expect(z - d.arch).toBeGreaterThan(d.back);
        if (!d.hood || a) expect(z + d.arch).toBeLessThan(d.front);
        else expect(z - d.arch).toBeGreaterThan(-d.hood);
      }
      for (const [a, door] of d.doors.entries()) {
        expect(door.z - door.width / 2).toBeGreaterThan(d.back);
        expect(door.z + door.width / 2).toBeLessThan(d.front);
        if (!k && p.driverCab && door.side === (p.driveSide === "left" ? -1 : 1))
          expect(door.z + door.width / 2).toBeLessThan(d.front - 1.25);
        for (const z of d.axles)
          expect(Math.abs(z - door.z)).toBeGreaterThan(door.width / 2 + d.arch);
        for (const other of d.doors.slice(a + 1))
          if (other.side === door.side)
            expect(Math.abs(door.z - other.z)).toBeGreaterThan((door.width + other.width) / 2);
      }
      for (const deck of d.decks) {
        expect(deck.sill).toBeGreaterThan(Math.max(deck.floor, d.radius + d.arch));
        expect(deck.lintel).toBeLessThan(deck.ceiling);
        expect(deck.lintel - deck.sill).toBeGreaterThan(0.6199);
        expect(deck.ceiling).toBeLessThan(d.decks[deck.index + 1]?.floor ?? d.height);
      }
      const prev = units[k - 1];
      if (prev) {
        const a = place(prev, [0, 0, -prev.length - d.pin]),
          b = place(d, [0, 0, d.pin]);
        expect(a[0]).toBeCloseTo(b[0], 10);
        expect(a[2]).toBeCloseTo(b[2], 10);
        for (const x of [-d.width / 2, d.width / 2]) {
          const u = place(prev, [x, 0, -prev.length]),
            v = place(d, [x, 0, 0]);
          expect(Math.hypot(u[0] - v[0], u[2] - v[2])).toBeGreaterThan(0.279);
        }
      }
    }
  }
});

it("round trips passenger controls and reserves the last double-deck landing", () => {
  expect(new Set(fields.map((f) => f.key)).size).toBe(fields.length);
  expect(fields.length).toBeGreaterThan(160);
  expect(parameters(defaults)).toEqual(defaults);
  for (const field of fields)
    for (const condition of field.visibleWhen ?? [])
      for (const [name, values] of Object.entries(condition))
        for (const value of values) parameters({ [name]: value });
  for (const bad of [
    { length: 4.81 },
    { sections: 1.5 },
    { axles: 0 },
    { design: "other:pin" },
    { driverCab: 1 },
    { tint: NaN },
    { noseDepth: Infinity },
    { seatStyle: "missing" },
    null,
    [],
  ])
    expect(() => parameters(bad)).toThrow();
  for (const sections of [1, 2, 3]) {
    const unit = layout(
      parameters({
        sections,
        driveSide: "right",
        doorSide: "both",
        doorCount: 9,
        decks: 2,
        axles: 4,
        thirdLength: 3.8,
        length: 4.8,
        radius: 0.62,
      }),
    ).at(-1);
    if (!unit) throw Error("Missing body");
    for (const z of unit.axles) expect(z - unit.arch - unit.back).toBeGreaterThan(1.65);
    for (const door of unit.doors)
      if (door.side === -1) expect(door.z - door.width / 2 - unit.back).toBeGreaterThan(1.65);
  }
});
