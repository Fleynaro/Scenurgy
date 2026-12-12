import { expect, it } from "vitest";
import fc from "fast-check";
import { parseDurableId } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import {
  flightCellBytes,
  flightCentre,
  flightWindow,
  guardFlight,
} from "../../apps/client/terrain/generation/flight-window";
import type { FlightSurface } from "../../apps/client/terrain/generation/flight-window";

const owner = parseDurableId("region:one", "");
const frame = parseDurableId("frame:one", "");
const recipe = "a".repeat(64);
const key = ({ x, z }: SurfaceCell) => [x, z].join(":");

it("predicts one cell of signed movement, not the gaze, with bounded edge hysteresis", () => {
  expect(flightCentre([0, -1], [-10, 0])).toEqual({ x: -1, z: -1 });
  const west = flightCentre([-64, 0], [-1, 0]);
  expect(flightCentre([-65, 0], [-1, 0], west)).toEqual(west);
  expect(flightCentre([-73, 0], [-1, 0], west)).toEqual({ x: -3, z: 0 });
  expect(flightCentre([10, 10], [0, 0])).toEqual({ x: 0, z: 0 });
  expect(flightCentre([1e16, -1e16], [0, 1])).toEqual({ x: 2 ** 31 - 4, z: -(2 ** 31) + 3 });
  expect(() => flightCentre([NaN, 0], [0, 1])).toThrow();
  expect(() => flightCentre([0, 1], [1, Infinity])).toThrow();
  fc.assert(
    fc.property(
      fc.integer({ min: -2000000000, max: 2000000000 }),
      fc.integer({ min: -2000000000, max: 2000000000 }),
      fc.integer({ min: -90, max: 90 }),
      fc.integer({ min: -90, max: 90 }),
      (x, z, dx, dz) => {
        const eye = [x * 64 + 17, z * 64 + 23] as const;
        const centre = flightCentre(eye, [dx, dz]);
        expect(guardFlight(centre, eye)).toEqual(eye);
        const [a, b] = guardFlight(centre, [eye[0] + dx * 100, eye[1] + dz * 100]);
        expect(Math.abs(a - (centre.x * 64 + 32))).toBeLessThanOrEqual(144);
        expect(Math.abs(b - (centre.z * 64 + 32))).toBeLessThanOrEqual(144);
        expect(flightCentre(eye, [dx * 16, dz * 16])).toEqual(centre);
      },
    ),
    { seed: 1309, numRuns: 400 },
  );
});

/** Caller-owned handles expose accidental re-generation, leaks and stale activation. */
function fixture(load?: FlightSurface<SurfaceCell>["load"]) {
  let current = true;
  const released = new Set<SurfaceCell>();
  const frames: (readonly SurfaceCell[])[] = [];
  const stream = flightWindow<SurfaceCell>({
    owner,
    frame,
    recipe,
    current: () => current,
    load: load ?? ((cell) => Promise.resolve({ value: cell, bytes: 80 })),
    show: (_, cells) => frames.push(cells),
    dispose: (cell) => {
      expect(released.has(cell)).toBe(false);
      released.add(cell);
    },
  });
  return {
    stream,
    frames,
    released,
    invalidate: () => {
      current = false;
    },
  };
}

it("retains intersecting owners across long signed runs; no growing world index", async () => {
  const { stream, frames, released } = fixture();
  const centres = [
    { x: 0, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: 1 },
  ];
  for (const c of centres) expect(await stream.shift(c)).toBe("Ready");
  expect(stream.stats()).toMatchObject({ units: 25, leases: 1, providerCalls: 25 + 5 + 9 });
  expect(released.size).toBe(14);
  for (let i = 0; i < centres.length - 1; i++) {
    const next = new Map(frames[i + 1]?.map((cell) => [key(cell), cell]));
    for (const seen of frames[i] ?? [])
      if (next.has(key(seen))) expect(next.get(key(seen))).toBe(seen);
  }
  for (let i = 0; i < 36; i++) {
    expect(await stream.shift({ x: -350000 + i * 7300, z: 1887800000 - i })).toBe("Ready");
    expect(stream.stats()).toMatchObject({
      units: 25,
      leases: 1,
      running: 0,
      residentBytes: 25 * 80,
    });
  }
  expect(stream.stats().peakChargedBytes).toBeLessThanOrEqual(25 * (flightCellBytes + 80));
  expect(await stream.shift({ x: 2 ** 31 - 1, z: 0 })).toBe("Failed");
  await stream.close();
  expect(released.size).toBe(stream.stats().providerCalls);
  expect(stream.stats()).toMatchObject({ leases: 0, units: 0, chargedBytes: 0, residentBytes: 0 });
});

it("discards superseded, over-budget and stale results without tearing down the live window", async () => {
  let complete = () => {};
  let begin: (signal: AbortSignal) => void = () => {
    throw Error("Missing start fence");
  };
  const wait = new Promise<void>((resolve) => {
    complete = resolve;
  });
  const started = new Promise<AbortSignal>((resolve) => {
    begin = resolve;
  });
  const { stream, frames, released, invalidate } = fixture(async (cell, signal) => {
    if (cell.x === 18) {
      begin(signal);
      await wait;
    }
    return { value: cell, bytes: cell.x === 38 ? flightCellBytes + 1 : 80 };
  });
  expect(await stream.shift({ x: 0, z: 0 })).toBe("Ready");
  const abandoned = stream.shift({ x: 20, z: 0 });
  const signal = await started;
  const replacement = stream.shift({ x: -10, z: -10 });
  expect(signal.aborted).toBe(true);
  expect(await abandoned).toBe("Retired");
  expect(frames).toHaveLength(1);
  expect(released.size).toBe(0);
  complete();
  expect(await replacement).toBe("Ready");
  expect(released.size).toBe(26);
  expect(await stream.shift({ x: 40, z: 0 })).toBe("Failed");
  expect(stream.stats()).toMatchObject({ leases: 1, units: 25 });
  const stale = stream.shift({ x: 1, z: 0 });
  invalidate();
  expect(await stale).toBe("Retired");
  expect(frames).toHaveLength(2);
  await stream.close();
  expect(await stream.shift({ x: 0, z: 0 })).toBe("Retired");
  expect(released.size).toBe(stream.stats().providerCalls);
});

it("reverses into the displayed area before a pending worker returns and blocks a rejected contact handoff", async () => {
  let entered: (signal: AbortSignal) => void = () => {
    throw Error("Missing barrier");
  };
  const started = new Promise<AbortSignal>((resolve) => {
    entered = resolve;
  });
  let finish = () => {};
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const shown: SurfaceCell[] = [],
    admitted: SurfaceCell[] = [],
    disposed: SurfaceCell[] = [];
  const config: FlightSurface<SurfaceCell> = {
    owner,
    frame,
    recipe,
    cellBytes: 2 * flightCellBytes,
    current: () => true,
    async load(cell, signal) {
      if (cell.x === 3) {
        entered(signal);
        await pending;
      }
      return { value: cell, bytes: flightCellBytes + 1 };
    },
    admit(centre, all) {
      expect(all).toHaveLength(25);
      admitted.push(centre);
      return centre.x !== -1;
    },
    show: (centre) => {
      shown.push(centre);
    },
    dispose: (cell) => {
      disposed.push(cell);
    },
  };
  expect(() => flightWindow({ ...config, cellBytes: 4 * 1024 * 1024 })).toThrow();
  const stream = flightWindow(config),
    origin = { x: 0, z: 0 };
  expect(await stream.shift(origin)).toBe("Ready");
  const outward = stream.shift({ x: 1, z: 0 }),
    signal = await started;
  stream.retire();
  expect(signal.aborted).toBe(true);
  expect(await outward).toBe("Retired");
  expect(admitted).toEqual([origin]);
  finish();
  expect(await stream.shift({ x: -1, z: 0 })).toBe("Failed");
  expect(admitted).toEqual([origin, { x: -1, z: 0 }]);
  expect(shown).toEqual([origin]);
  expect(stream.stats()).toMatchObject({ leases: 1, units: 25 });
  expect(await stream.shift({ x: 0, z: -1 })).toBe("Ready");
  expect(shown).toEqual([origin, { x: 0, z: -1 }]);
  await stream.close();
  expect(new Set(disposed).size).toBe(stream.stats().providerCalls);
});

it("retains a metric guard edge at a non-binary signed pitch without admitting the next ULP", () => {
  const focus = { x: -128, z: 127 };
  const pitch = 4.3,
    width = 8 * pitch,
    half = (17 * pitch) / 2;
  const x = -4345.15,
    z = (127 - 1.75) * width - half;
  // The former round-trip to scheduler units placed this *exact* edge
  // one representable value beyond the limit, dropping a valid bookmark.
  expect(((x + half) * 64) / width).toBeGreaterThan((-128 + 2.75) * 64);
  const stride = 2 ** (Math.floor(Math.log2(Math.abs(x))) - 52);
  expect(x + stride).toBeGreaterThan(x);
  expect(guardFlight(focus, [x + stride, z - stride], width, half)).toEqual([x, z]);
  expect(guardFlight(focus, [x, z], width, half)).toEqual([x, z]);
  expect(guardFlight(focus, [x - stride, z + stride], width, half)).toEqual([
    x - stride,
    z + stride,
  ]);
});
