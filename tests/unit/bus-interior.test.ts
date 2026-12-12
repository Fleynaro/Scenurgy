import { expect, it } from "vitest";
import { parameters, type BusParameters } from "@scenurgy/vehicles-pack/buses/parameters";
import { layout } from "@scenurgy/vehicles-pack/buses/layout";
import { Bus, Pen } from "@scenurgy/vehicles-pack/buses/mesh";
import { interior } from "@scenurgy/vehicles-pack/buses/interior";

/** @param request - Same sparse controls as the provider.
 * @returns Local inventories before the shared writer poses the sections. */
function build(request: Partial<BusParameters>) {
  const p = parameters(request);
  return layout(p).map((d) => {
    const b = new Bus(p, d, 941);
    interior(b);
    return b;
  });
}

/** @param parts - Rigid sections. @param level - Requested detail.
 * @returns A real indexed draw set. A missing result is always a failure. */
function render(parts: Bus[], level: number) {
  const draws = new Pen(level).render(parts);
  if (!draws) throw Error("Missing interior buffers");
  return draws;
}

it("fits asymmetric rows, explicit counts and the absence of both passenger and driver seats", () => {
  for (const [l, r] of [
    [1, 1],
    [2, 1],
    [2, 2],
    [2, 3],
  ] as const) {
    const [b] = build({
      length: 14,
      width: 2.84,
      driverCab: false,
      seatsLeft: l,
      seatsRight: r,
      rowLimit: 2,
      doorCount: 1,
      floorHeight: 1.28,
    });
    const seats = b?.ports.filter((t) => t.role === "seat") ?? [];
    expect(seats.filter((t) => t.at[0] < 0)).toHaveLength(2 * l);
    expect(seats.filter((t) => t.at[0] > 0)).toHaveLength(2 * r);
    expect(b?.parts.some((t) => t.type === "DriverStation")).toBe(false);
  }
  const [bare] = build({
    seating: "standing",
    driverCab: false,
    handrails: "none",
    saloonLights: "none",
  });
  expect(bare?.ports.map((p) => p.role)).toEqual(["aisle"]);
  expect(bare?.parts.some((t) => t.type === "StandingArea")).toBe(true);
  expect(
    bare?.parts.some((t) => ["Seat", "Stanchion", "CeilingLamp", "HandStrap"].includes(t.type)),
  ).toBe(false);
  expect(() => parameters({ seatsRight: 4 })).toThrow();
  expect(() => parameters({ rowLimit: -1 })).toThrow();
});

it("leaves a real aperture over each stair, free of collision proxies and indexed deck surfaces", () => {
  const parts = build({
    driveSide: "right",
    decks: 2,
    doorSide: "both",
    doorCount: 5,
    seating: "inward",
    width: 2.65,
  });
  const b = parts[0];
  if (!b) throw Error("No first deck");
  const treads = b.proxies.filter((t) => t.id.includes(".stairs.step"));
  expect(treads.length).toBeGreaterThan(6);
  for (const level of [0, 1, 2]) {
    const draws = render(parts, level);
    const slabs = b.proxies.filter((t) => t.id.startsWith("saloon1.floor"));
    expect(slabs.length).toBeGreaterThan(1);
    for (const stair of treads) {
      const [x, , z] = stair.at;
      expect(
        slabs.some(
          (s) => Math.abs(s.at[0] - x) < s.size[0] / 2 && Math.abs(s.at[2] - z) < s.size[2] / 2,
        ),
      ).toBe(false);
      // Each slab is an axis-aligned orthotope. Read its footprint from
      // the emitted geometry and check the vertical ray at every tread.
      for (const draw of draws)
        for (const range of draw.surfaces) {
          if (!/^section0\.saloon1\.floor\d+\.(floor|ceiling)$/u.test(range.slot)) continue;
          let l = Infinity,
            r = -Infinity,
            a = Infinity,
            c = -Infinity;
          for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++) {
            const vertex = draw.indices[j];
            if (vertex === undefined) throw Error("Bad triangle");
            const u = draw.positions[vertex * 3],
              v = draw.positions[vertex * 3 + 2];
            if (u === undefined || v === undefined) throw Error("Bad vertex");
            l = Math.min(l, u);
            r = Math.max(r, u);
            a = Math.min(a, v);
            c = Math.max(c, v);
          }
          expect(x > l && x < r && z > a && z < c).toBe(false);
        }
    }
  }
});

it("keeps every passenger allocation out of the door and wheel envelopes across 128 combinations", () => {
  for (let i = 0; i < 128; i++) {
    const buses = build({
      width: i & 1 ? 1.88 : 3.5,
      floorHeight: i & 2 ? 0.24 : 1.55,
      decks: i & 4 ? 2 : 1,
      length: i & 8 ? 4.8 : 15,
      sections: i & 16 ? 3 : 1,
      radius: i & 32 ? 0.62 : 0.29,
      hoodLength: i & 64 ? 1.7 : 0,
      driveSide: "right",
      seating: i % 3 ? "mixed" : "facing",
      seatsRight: 3,
      seatRecline: 20,
      doorSide: "both",
      doorCount: 1 + (i % 8),
      axles: 2 + (i % 3),
      tyreWidth: 0.35,
      headrests: true,
    });
    let flights = 0;
    for (const b of buses) {
      const { d } = b;
      flights += b.parts.filter((t) => t.type === "Staircase").length;
      const floors = b.proxies.filter((t) => t.id.includes(".floor"));
      for (const seat of b.ports.filter((t) => t.role === "seat")) {
        const [x, y, z] = seat.at;
        expect(
          floors.some(
            (f) =>
              Math.abs(f.at[0] - x) <= f.size[0] / 2 &&
              Math.abs(f.at[2] - z) <= f.size[2] / 2 &&
              Math.abs(f.at[1] + f.size[1] / 2 + b.p.cushionHeight - y) < 1e-8,
          ),
        ).toBe(true);
        if (!seat.id.startsWith("saloon0.")) continue;
        const shapes = b.proxies.filter((t) => t.id === seat.id || t.id === seat.id + ".back");
        expect(shapes).toHaveLength(2);
        for (const q of shapes) {
          for (const door of d.doors)
            if (door.side * x > 0)
              expect(Math.abs(q.at[2] - door.z)).toBeGreaterThan((q.size[2] + door.width) / 2);
          if (b.p.floorHeight < 2 * d.radius)
            for (const axle of d.axles)
              expect(Math.abs(q.at[2] - axle)).toBeGreaterThan(q.size[2] / 2 + d.arch);
        }
      }
    }
    expect(flights).toBe(i & 4 ? 1 : 0);
  }
});

it("retains exact part-to-slot ownership and progressively cheaper geometry for two uses of the same deck", () => {
  for (const seating of ["facing", "camper"] as const) {
    const units = build({
      seating,
      length: 15,
      doorCount: 1,
      sections: 3,
      luggageRack: "open",
      luggage: 100,
      floorHeight: 1.32,
      seatBelts: true,
      seatPockets: true,
      headrests: true,
      armrests: true,
      dashboard: "digital",
      gearLever: true,
      seatStyle: "slatted",
      saloonLights: "round",
    });
    const types = units.flatMap((b) => b.parts.map((t) => t.type));
    expect(types).toContain(seating === "camper" ? "Berth" : "SeatBelt");
    if (seating === "camper") expect(types).toContain("Galley");
    let budget = 95000;
    for (const level of [0, 1, 2]) {
      const draws = render(units, level);
      const owners = new Set(
        draws.flatMap((d) => d.surfaces.map((s) => s.slot.slice(0, s.slot.lastIndexOf(".")))),
      );
      const expected = units.flatMap((b) =>
        b.parts.filter((t) => t.last >= level).map((t) => b.d.id + "." + t.id),
      );
      expect(owners.size).toBe(expected.length);
      expect(expected.every((id) => owners.has(id))).toBe(true);
      const triangles = draws.reduce((n, d) => n + d.indices.length / 3, 0);
      expect(triangles).toBeLessThan(budget);
      budget = triangles;
      expect(
        draws.every((d) => d.positions.every(Number.isFinite) && d.normals.every(Number.isFinite)),
      ).toBe(true);
    }
  }
});

/** @param draws - Actual merged buffer data, including local range metadata.
 * @param path - Expected physical part in the first, unrotated unit.
 * @param anchor - Unscaled local point whose support must survive simplification.
 * @returns Whether a horizontal triangle contains this point. The signed
 * edge tests admit either winding. A micro-metre of height tolerance and
 * one square micro-unit in projection cover Float32 rounding at 15 m. */
function supported(
  draws: ReturnType<typeof render>,
  path: string,
  anchor: readonly [number, number, number],
) {
  const [x, y, z] = anchor;
  for (const draw of draws)
    for (const range of draw.surfaces) {
      if (!range.slot.startsWith("section0." + path + ".")) continue;
      for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j += 3) {
        const signs: number[] = [];
        for (let i = 0; i < 3; i++) {
          const a = draw.indices[j + i],
            c = draw.indices[j + ((i + 1) % 3)];
          if (a === undefined || c === undefined) throw Error("Unbound triangle");
          const ax = draw.positions[3 * a],
            ay = draw.positions[3 * a + 1],
            az = draw.positions[3 * a + 2],
            cx = draw.positions[3 * c],
            cz = draw.positions[3 * c + 2];
          if (
            ax === undefined ||
            ay === undefined ||
            az === undefined ||
            cx === undefined ||
            cz === undefined
          )
            throw Error("Bad position");
          if (Math.abs(ay - y) > 1e-6) break;
          signs.push((ax - x) * (cz - z) - (cx - x) * (az - z));
        }
        if (signs.length === 3 && (Math.min(...signs) >= -1e-6 || Math.max(...signs) <= 1e-6))
          return true;
      }
    }
  return false;
}

it("binds the walking strip and all slatted seat anchors to actual horizontal triangles", () => {
  const units = build({
    decks: 2,
    seatStyle: "slatted",
    seating: "mixed",
    stairPosition: "middle",
    seatsRight: 3,
    floorHeight: 1.2,
    accessibleBay: "front",
  });
  const b = units[0];
  if (!b) throw Error("Missing leading unit");
  expect(b.ports.filter((t) => t.role === "aisle")).toHaveLength(2);
  expect(b.parts.some((t) => t.type === "StandingArea")).toBe(true);
  for (const level of [0, 1, 2]) {
    const draws = render(units, level);
    for (const port of b.ports) {
      const path = port.role === "aisle" ? port.id : port.id + ".pan";
      expect(supported(draws, path, port.at), path).toBe(true);
      // A displaced datum must fail the very same probe.
      expect(supported(draws, path, [port.at[0], port.at[1] + 0.02, port.at[2]])).toBe(false);
    }
  }
});
