import { expect, it } from "vitest";
import { fabricate, parameters, Pen, planTrain } from "@scenurgy/vehicles-pack/trains";
import type { Car, TrainRequest } from "@scenurgy/vehicles-pack/trains";
import type { GeometryBatch } from "@scenurgy/asset-sdk";

/** @param request - Sparse, independently authored rolling stock.
 * @returns Body of the first unit, excluding ordinary swivelling bogies. */
function body(request: TrainRequest): Car {
  const [member] = planTrain(request);
  if (!member) throw Error("Missing planned unit");
  const [car] = fabricate(member);
  if (!car) throw Error("Missing fabricated body");
  return car;
}

/** @param car - Isolated assembly. @param level - Near, medium or far.
 * @returns Real indexed draws in the train frame. */
function geometry(car: Car, level: number): readonly GeometryBatch[] {
  const meshes = new Pen(level).render([car]);
  if (!meshes) throw Error("Unexpected geometry refusal");
  return meshes;
}

it("retains independently fitted steam axles, quartering and contact patches across all levels", () => {
  // In particular the lower end of the 10 m frame can have six driving
  // axles and two lead axles. A long narrow-gauge frame can have just two.
  for (const length of [10, 30]) {
    const n = length === 10 ? 6 : 2;
    const car = body({
      kind: "steam",
      length,
      gauge: 1,
      width: 2.3,
      height: 2.4,
      deck: 1.05,
      locoCabLength: 100,
      driverSize: 100,
      driverCount: n,
      driverPhase: 0,
      leadingAxles: 2,
      trailingAxles: 1,
    });
    const contacts = car.ports.filter((p) => p.role === "railContact");
    expect(contacts).toHaveLength((n + 3) * 2);
    const drivers = car.parts.filter((p) => p.type === "DrivingWheel" && p.at[0] > 0);
    expect(drivers).toHaveLength(n);
    const first = drivers[0];
    if (!first) throw Error("No coupled wheels");
    const right = car.parts.find((p) => p.id === first.id + ".pin");
    const left = car.parts.find((p) => p.id === first.id.replace("right", "left") + ".pin");
    if (!left || !right) throw Error("Missing opposing crankpins");
    // Right-hand dead centre means zero vertical excursion on the right
    // and zero longitudinal excursion on the left, at equal crank throw.
    expect(right.at[1]).toBeCloseTo(first.at[1], 10);
    expect(left.at[2]).toBeCloseTo(first.at[2], 10);
    expect(right.at[2] - first.at[2]).toBeCloseTo(left.at[1] - first.at[1], 10);
    for (const level of [0, 1, 2]) {
      const batches = geometry(car, level);
      for (const port of contacts) {
        expect(Math.abs(port.at[0])).toBe(0.5);
        expect(port.at[1]).toBe(0);
        const key = car.d.id + "." + port.id + ".steel";
        // Measure the indexed bottom edge in a straight frame. Both sides
        // of the polished band must physically straddle the support port.
        let lo = Infinity,
          hi = -Infinity;
        for (const m of batches)
          for (const range of m.surfaces) {
            if (range.slot !== key) continue;
            for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
              const v = 3 * (m.indices[i] ?? -1);
              if (m.positions[v + 1] !== 0) continue;
              const x = m.positions[v] ?? NaN;
              lo = Math.min(lo, x);
              hi = Math.max(hi, x);
              expect(m.positions[v + 2]).toBeCloseTo(car.d.origin[2] + port.at[2], 4);
            }
          }
        expect(lo).toBeLessThan(port.at[0]);
        expect(hi).toBeGreaterThan(port.at[0]);
      }
    }
  }
});

/** @param meshes - Real draws for an unreversed, straight vehicle.
 * @param x - Transverse sample. @param y - Height above rail.
 * @returns Nearest actual part slot looking down −Z. Project triangles
 * onto XY, reject points outside, then interpolate depth barycentrically.
 * The first crossing must be glass even when the background is opaque. */
function frontHit(meshes: readonly GeometryBatch[], x: number, y: number) {
  let result = "",
    max = -Infinity;
  for (const m of meshes)
    for (const s of m.surfaces) {
      const point = (k: number) => m.positions[3 * (m.indices[k] ?? -1)] ?? NaN;
      const height = (k: number) => m.positions[3 * (m.indices[k] ?? -1) + 1] ?? NaN;
      const depth = (k: number) => m.positions[3 * (m.indices[k] ?? -1) + 2] ?? NaN;
      for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k += 3) {
        const ax = point(k),
          bx = point(k + 1),
          cx = point(k + 2);
        const ay = height(k),
          by = height(k + 1),
          cy = height(k + 2);
        const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(det) < 1e-10) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
        const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z = u * depth(k) + v * depth(k + 1) + (1 - u - v) * depth(k + 2);
        if (z > max) {
          max = z;
          result = s.slot;
        }
      }
    }
  return result;
}

it("picks each windshield through its actual aperture, and the painted shell below it", () => {
  for (const locoPanes of ["triple", "panoramic"] as const) {
    const c = body({
      kind: "electric",
      locoPanes,
      locoRake: 100,
      locoWipers: false,
      locoVisor: false,
    });
    const panes = c.parts.filter((q) => q.type === "Windshield" && q.at[2] > 0);
    expect(panes).toHaveLength(locoPanes === "triple" ? 3 : 1);
    for (const l of [0, 1, 2]) {
      const meshes = geometry(c, l);
      for (const pane of panes) {
        expect(frontHit(meshes, pane.at[0] + 0.061, pane.at[1] + 0.037)).toBe(
          c.d.id + "." + pane.id + ".glass",
        );
      }
      expect(frontHit(meshes, 0.024, c.d.deck + 0.05)).toMatch(/frontCab\./u);
    }
  }
});

it("fits both roof pickups on a short driving trailer without shifting their mounts on folding", () => {
  const config = {
    kind: "tram",
    unitNose: "needle",
    length: 10,
    unitNoseLength: 100,
    collectorCount: 2,
    collector: "diamond",
    roofCoolers: 3,
  } as const;
  const raised = body({ ...config, collectorRaised: "both" });
  const folded = body({ ...config, collectorRaised: "none" });
  const mounts = (c: Car) => c.ports.filter((q) => q.id.includes("Pickup") && q.role === "mount");
  expect(mounts(raised)).toHaveLength(8);
  expect(mounts(raised)).toEqual(mounts(folded));
  for (const q of mounts(raised)) {
    expect(q.at[2]).toBeLessThan(0.4);
    expect(q.at[1]).toBeCloseTo(raised.d.deck + raised.d.height, 9);
  }
  expect(body({ ...config, collector: "none" }).parts.some((q) => q.type === "Insulator")).toBe(
    false,
  );
  expect(() => parameters({ collectorLift: 2 })).toThrow();
  expect(() => parameters({ driverCount: 2.5 })).toThrow();
});

it("omits disabled equipment and keeps combustion and electric roles separate", () => {
  const parts = (kind: "diesel" | "electric" | "shunter" | "american" | "tender" | "steam") =>
    new Set(
      body({
        kind,
        tenderLoad: "empty",
        locoVentStyle: "sealed",
        locoHorns: 0,
        steamPipes: false,
        hoodRadiator: false,
      }).parts.map((q) => q.type),
    );
  for (const kind of ["shunter", "american", "diesel"] as const) {
    const inventory = parts(kind);
    expect(inventory.has("ExhaustStack")).toBe(true);
    expect(inventory.has("AirHorn")).toBe(false);
    expect(inventory.has("Pantograph")).toBe(false);
    expect(inventory.has("VentLouvre")).toBe(false);
  }
  expect(parts("electric").has("ExhaustStack")).toBe(false);
  expect(parts("steam").has("SteamPipe")).toBe(false);
  expect(parts("tender").has("Coal")).toBe(false);
});
