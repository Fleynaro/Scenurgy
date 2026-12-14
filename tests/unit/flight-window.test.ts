import { expect, it } from "vitest";
import fc from "fast-check";
import { parseDurableId } from "@scenurgy/contracts";
import { stableRoadLead } from "../../apps/client/rendering/site/walk-window";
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

it.each([
  { x: 0.5, z: 0 }, // malformed
  { x: 2 ** 31 - 3, z: 0 }, // clipped positive halo
  { x: 0, z: -(2 ** 31) + 2 }, // clipped negative halo
])("fences a pending display even when the next demand is refused ($x, $z)", async (invalid) => {
  let begin: (signal: AbortSignal) => void = () => {
      throw Error("Missing worker fence");
    },
    finish = () => {};
  const started = new Promise<AbortSignal>((resolve) => {
      begin = resolve;
    }),
    wait = new Promise<void>((resolve) => {
      finish = resolve;
    });
  const admitted: number[] = [],
    shown: number[] = [],
    released = new Set<SurfaceCell>();
  const stream = flightWindow<SurfaceCell>({
    owner,
    frame,
    recipe,
    current: () => true,
    async load(cell, signal) {
      if (cell.x === 3) {
        begin(signal);
        await wait; // The producer ignores cancellation until it returns its buffer.
      }
      return { value: cell, bytes: 80 };
    },
    admit(centre) {
      admitted.push(centre.x);
      return true;
    },
    show(centre) {
      shown.push(centre.x);
    },
    dispose(cell) {
      released.add(cell);
    },
  });
  expect(await stream.shift({ x: 0, z: 0 })).toBe("Ready");
  const stale = stream.shift({ x: 1, z: 0 });
  const signal = await started;
  expect(await stream.shift(invalid)).toBe("Failed");
  const held = stream.stats();
  finish();
  expect(await stale).toBe("Retired");
  expect(signal.aborted).toBe(true);
  expect(held).toMatchObject({
    visibleUnits: 25,
    leases: 1,
    running: 1,
    pendingUnits: 1,
    chargedBytes: 25 * 80 + flightCellBytes,
  });
  expect(await stream.shift({ x: -1, z: 0 })).toBe("Ready");
  expect(admitted).toEqual([0, -1]);
  expect(shown).toEqual([0, -1]);
  expect(released.size).toBe(6); // Only the obsolete receipt and the five displaced owners.
  expect(stream.stats()).toMatchObject({ units: 25, providerCalls: 31, chargedBytes: 25 * 80 });
  await stream.close();
  expect(released.size).toBe(31);
  expect(stream.stats().chargedBytes).toBe(0);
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

it("bounds inactive pages by count and measured charge, never by claimed visual size", async () => {
  for (const [delta, bytes, retained] of [
    [2, 512 * 1024, 10], // 5 MiB, within both limits.
    [4, 64, 0], // Twenty idle handles are too many even when tiny.
    [1, 2 * 1024 * 1024, 0], // Five oversized handles are too heavy.
  ] as const) {
    const disposed = new Set<SurfaceCell>(),
      visible = new Set<SurfaceCell>();
    const stream = flightWindow<SurfaceCell>({
      owner,
      frame,
      recipe,
      cellBytes: 2 * 1024 * 1024,
      current: () => true,
      load: (cell) => Promise.resolve({ value: cell, bytes }),
      dispose(cell) {
        expect(disposed.has(cell)).toBe(false);
        disposed.add(cell);
        visible.delete(cell);
      },
      show(_centre, cells) {
        for (const cell of cells) visible.add(cell);
      },
      turnaround: {
        hide(cell) {
          visible.delete(cell);
        },
        verify: (values) =>
          Promise.resolve(values.every((v) => !disposed.has(v) && !visible.has(v))),
      },
    });
    const origin = { x: 0, z: 0 };
    expect(await stream.shift(origin)).toBe("Ready");
    expect(await stream.shift({ x: delta, z: 0 })).toBe("Ready");
    expect(visible.size).toBe(25);
    expect(stream.stats()).toMatchObject({
      parkedUnits: retained,
      parkedBytes: retained * bytes,
      units: 25 + retained,
      visibleUnits: 25,
      pendingUnits: 0,
    });
    expect(await stream.shift(origin)).toBe("Ready");
    expect(stream.stats()).toMatchObject({
      providerCalls: 25 + 10 * delta - retained,
      resumed: retained,
    });
    await stream.close();
    expect(disposed.size).toBe(stream.stats().providerCalls);
    expect(visible.size).toBe(0);
    expect(stream.stats()).toMatchObject({
      units: 0,
      leases: 0,
      parkedUnits: 0,
      chargedBytes: 0,
      residentBytes: 0,
    });
  }
});

it.each(["close", "retire", "replace", "revoke"] as const)(
  "cannot publish a late parked verification after %s",
  async (action) => {
    let current = true,
      complete = () => {};
    const barrier = new Promise<boolean>((resolve) => {
      complete = () => {
        resolve(true);
      };
    });
    const seen: string[] = [],
      released = new Set<SurfaceCell>();
    const stream = flightWindow<SurfaceCell>({
      owner,
      frame,
      recipe,
      current: () => current,
      load: (cell) => Promise.resolve({ value: cell, bytes: 80 }),
      dispose: (cell) => {
        released.add(cell);
      },
      admit(centre) {
        seen.push(key(centre));
        return true;
      },
      show() {},
      turnaround: { hide() {}, verify: () => barrier },
    });
    const origin = { x: -127, z: 806 };
    expect(await stream.shift(origin)).toBe("Ready");
    expect(await stream.shift({ x: -125, z: 804 })).toBe("Ready");
    expect(stream.stats()).toMatchObject({ parkedUnits: 16, leases: 2, units: 41 });
    const blocked = stream.shift(origin);
    expect(stream.stats()).toMatchObject({
      parkedUnits: 0,
      visibleUnits: 25,
      pendingUnits: 16,
      leases: 2,
      units: 41,
    });
    const closing = action === "close" ? stream.close() : undefined;
    if (action === "retire") stream.retire();
    if (action === "revoke") current = false;
    const replacement = action === "replace" ? stream.shift({ x: 993, z: 137 }) : undefined;
    if (!closing)
      expect(stream.stats()).toMatchObject({ pendingUnits: 16, units: 41, providerCalls: 41 });
    complete();
    expect(await blocked).toBe("Retired");
    if (closing) await closing;
    if (replacement) expect(await replacement).toBe("Ready");
    expect(seen).toEqual(["-127:806", "-125:804", ...(action === "replace" ? ["993:137"] : [])]);
    expect(stream.stats().peakChargedBytes).toBeLessThanOrEqual(51 * flightCellBytes);
    await stream.close();
    expect(stream.stats()).toMatchObject({
      units: 0,
      leases: 0,
      parkedUnits: 0,
      pendingUnits: 0,
      chargedBytes: 0,
    });
    expect(stream.stats().providerCalls).toBe(released.size);
  },
);

it.each(["revoke", "close", "supersede"] as const)(
  "does not remount a parked frame when native admission synchronously %ss its demand",
  async (action) => {
    const origin = { x: -7, z: 12 },
      visible = { x: -8, z: 12 },
      successor = { x: 4, z: 12 };
    const displayed: number[] = [];
    const hidden: string[] = [];
    const disposed = new Set<SurfaceCell>();
    let live = true;
    let interrupted = false;
    let closing: Promise<void> | undefined;
    let newer: Promise<"Ready" | "Failed" | "Retired"> | undefined;
    const stream = flightWindow<SurfaceCell>({
      owner,
      frame,
      recipe,
      current: () => live,
      load: (cell) => Promise.resolve({ value: cell, bytes: 80 }),
      show: (centre) => {
        displayed.push(centre.x);
      },
      admit(centre) {
        if (interrupted && centre.x === origin.x) {
          if (action === "close") closing = stream.close();
          else if (action === "supersede") newer = stream.shift(successor);
          else live = false;
        }
        // A native call can report success just as its view is being retired.
        return true;
      },
      turnaround: {
        hide: (cell) => {
          hidden.push(key(cell));
        },
        verify: () => Promise.resolve(true),
      },
      dispose(cell) {
        expect(disposed.has(cell)).toBe(false);
        disposed.add(cell);
      },
    });
    try {
      expect(await stream.shift(origin)).toBe("Ready");
      expect(await stream.shift(visible)).toBe("Ready");
      expect(stream.stats().parkedUnits).toBe(5);
      const hidesBefore = hidden.length;
      interrupted = true;
      expect(await stream.shift(origin)).toBe("Retired");
      expect(displayed.filter((x) => x === origin.x)).toHaveLength(1);
      if (action === "revoke") {
        expect(hidden).toHaveLength(hidesBefore);
        expect(stream.stats()).toMatchObject({ units: 25, visibleUnits: 25, parkedUnits: 0 });
      } else if (action === "close") {
        if (closing === undefined) throw Error("Scope was not closed");
        await closing;
        expect(hidden).toHaveLength(hidesBefore);
        expect(stream.stats()).toMatchObject({ units: 0, visibleUnits: 0, chargedBytes: 0 });
      } else {
        if (newer === undefined) throw Error("No replacement demand");
        expect(await newer).toBe("Ready");
        expect(displayed).toEqual([origin.x, visible.x, successor.x]);
        expect(stream.stats()).toMatchObject({ units: 25, visibleUnits: 25, parkedUnits: 0 });
      }
    } finally {
      await stream.close();
    }
    expect(disposed.size).toBe(stream.stats().providerCalls);
  },
);

it("defers staged and visible shape disposal until synchronous native close returns", async () => {
  const disposed = new Set<SurfaceCell>();
  const shown: number[] = [];
  let drain: Promise<void> | undefined;
  let previousPermit: (() => boolean) | undefined;
  const stream = flightWindow<SurfaceCell>({
    owner,
    frame,
    recipe,
    current: () => true,
    load: (cell) => Promise.resolve({ bytes: 80, value: cell }),
    admit(centre, pages, demand) {
      if (centre.x === 0) {
        expect(demand()).toBe(true);
        previousPermit = demand;
      } else {
        expect(demand()).toBe(true);
        drain = stream.close();
        expect(demand()).toBe(false);
        expect(pages).toHaveLength(25);
        expect(disposed.size).toBe(0);
        expect(stream.stats()).toMatchObject({ units: 30, chargedBytes: 2400 });
      }
      return true;
    },
    show(centre) {
      shown.push(centre.x);
    },
    dispose(cell) {
      expect(disposed.has(cell)).toBe(false);
      disposed.add(cell);
    },
  });
  expect(await stream.shift({ x: 0, z: 0 })).toBe("Ready");
  expect(previousPermit?.()).toBe(false); // The accepted permit cannot escape its callback.
  expect(await stream.shift({ x: 1, z: 0 })).toBe("Retired");
  if (drain === undefined) throw Error("No native shutdown");
  await drain;
  expect(shown).toEqual([0]);
  expect(disposed.size).toBe(30);
  expect(stream.stats()).toMatchObject({ visibleUnits: 0, units: 0, chargedBytes: 0 });
});

it("fits a three-stage retirement and successive disjoint proposals in the original 51 slots", async () => {
  const held: { signal: AbortSignal; complete(): void }[] = [];
  const shown: number[] = [],
    disposed = new Set<SurfaceCell>();
  const stream = flightWindow<SurfaceCell>({
    owner,
    frame,
    recipe,
    maxInFlight: 3,
    current: () => true,
    async load(cell, signal) {
      if (cell.x > 10) {
        await new Promise<void>((complete) => {
          held.push({ signal, complete });
        });
      }
      return { value: cell, bytes: flightCellBytes };
    },
    show(c) {
      shown.push(c.x);
    },
    dispose(cell) {
      expect(disposed.has(cell)).toBe(false);
      disposed.add(cell);
    },
  });
  const go = (x: number) => stream.shift({ x, z: 0 });
  expect(await go(0)).toBe("Ready");
  const stale = go(20);
  await expect.poll(() => held.length).toBe(3);
  const replaced = go(-30),
    newest = go(-40);
  expect(await replaced).toBe("Retired");
  expect(await stale).toBe("Retired");
  expect(held.every((h) => h.signal.aborted)).toBe(true);
  expect(stream.stats()).toMatchObject({
    units: 28,
    pendingUnits: 3,
    chargedBytes: 28 * flightCellBytes,
    running: 3,
    peakRunning: 3,
  });
  held[1]?.complete();
  await expect.poll(() => stream.stats().running).toBe(2);
  expect(shown).toEqual([0]);
  held[2]?.complete();
  expect(await newest).toBe("Ready");
  expect(shown).toEqual([0, -40]);
  expect(stream.stats()).toMatchObject({
    units: 26,
    pendingUnits: 1,
    chargedBytes: 26 * flightCellBytes,
    running: 1,
    peakChargedBytes: 51 * flightCellBytes,
  });
  const pending = go(40);
  await expect.poll(() => held.length).toBe(5);
  const waiting = go(-60);
  const closed = stream.close();
  expect(await pending).toBe("Retired");
  expect(await waiting).toBe("Retired");
  expect(stream.stats()).toMatchObject({ units: 3, running: 3, chargedBytes: 3 * flightCellBytes });
  for (const job of held) job.complete();
  await closed;
  expect(stream.stats()).toMatchObject({ running: 0, units: 0, chargedBytes: 0, leases: 0 });
  expect(disposed.size).toBe(stream.stats().providerCalls);
  expect(shown).toEqual([0, -40]);
});

it("requires measured one-pitch travel before anticipating an adjacent neighbour", () => {
  const pitch = 4.3,
    width = pitch * 8,
    lead = stableRoadLead(width);
  for (let i = 0; i < 80; i++) {
    expect(lead.ahead(0, 0, [1, 0])).toBeUndefined(); // held input against a stop
    expect(lead.ahead(i % 2 ? pitch / 2 : 0, 0, [i % 2 ? -1 : 1, 0])).toBeUndefined();
  }
  lead.reset();
  expect(lead.ahead(0, 0, [-1, 0])).toBeUndefined();
  expect(lead.ahead(-pitch + 1e-5, 0, [-1, 0])).toBeUndefined();
  expect(lead.ahead(-pitch, 0, [-7, 0])).toEqual([-pitch - width / 3, 0]);
  // Neither a change of bearing nor perpendicular displacement earns credit.
  expect(lead.ahead(-pitch, 0, [0, 1])).toBeUndefined();
  expect(lead.ahead(pitch, 0, [0, 1])).toBeUndefined();
  lead.reset();
  expect(lead.ahead(pitch, 0, [-1, -1])).toBeUndefined();
  const diagonal = lead.ahead(0, -pitch, [-1, -1]);
  expect(diagonal?.[0]).toBeCloseTo(-width / (3 * Math.SQRT2), 12);
  expect(diagonal?.[1]).toBeCloseTo(-pitch - width / (3 * Math.SQRT2), 12);
});

it.each(["publish", "tampered", "retired", "oversized"] as const)(
  "keeps a private forecast charged, invisible and independently rechecked (%s)",
  async (action) => {
    const active = new Set<SurfaceCell>(),
      disposed = new Set<SurfaceCell>(),
      admitted: string[] = [];
    let valid = true;
    const origin = { x: 4, z: 5 },
      next = { x: 5, z: 4 };
    const stream = flightWindow<SurfaceCell>({
      owner,
      frame,
      recipe,
      maxInFlight: 3,
      cellBytes: 2 * 1024 * 1024,
      current: () => valid,
      load: (cell) =>
        Promise.resolve({ value: cell, bytes: action === "oversized" ? 1024 * 1024 : 75 }),
      dispose(cell) {
        expect(disposed.has(cell)).toBe(false);
        disposed.add(cell);
        active.delete(cell);
      },
      admit(centre) {
        admitted.push(key(centre));
        return true;
      },
      show(_, cells) {
        for (const cell of cells) active.add(cell);
      },
      turnaround: {
        hide(cell) {
          active.delete(cell);
        },
        verify(cells) {
          expect(cells).toHaveLength(9);
          expect(cells.every((c) => !active.has(c) && !disposed.has(c))).toBe(true);
          return Promise.resolve(action !== "tampered");
        },
      },
    });
    expect(stream.forecast(next)).toBeUndefined();
    expect(await stream.shift(origin)).toBe("Ready");
    const before = Array.from(active);
    expect(stream.forecast(origin)).toBeUndefined();
    expect(stream.forecast({ x: 6, z: 5 })).toBeUndefined();
    expect(stream.forecast({ x: 5.5, z: 5 })).toBeUndefined();
    expect(await stream.forecast(next)).toBe(action !== "oversized");
    expect(stream.forecast({ x: 3, z: 6 })).toBeUndefined();
    expect(admitted).toEqual(["4:5"]);
    expect(Array.from(active)).toEqual(before);
    expect(stream.stats()).toMatchObject({
      forecasts: 1,
      forecastHits: 0,
      visibleUnits: 25,
      pendingUnits: 0,
      providerCalls: 34,
      parkedUnits: action === "oversized" ? 0 : 9,
      leases: action === "oversized" ? 1 : 2,
    });
    if (action === "retired") valid = false;
    const result = await stream.shift(next);
    if (action === "publish" || action === "oversized") {
      expect(result).toBe("Ready");
      expect(admitted).toEqual(["4:5", "5:4"]);
      expect(active.size).toBe(25);
      expect(stream.stats()).toMatchObject({
        providerCalls: action === "publish" ? 34 : 43,
        forecastHits: action === "publish" ? 1 : 0,
        resumed: 0,
        turns: 0,
      });
      if (action === "publish") {
        // A quick reversal consumes its exact parked predecessor. It is not
        // another forecast, and no provider or worker is called.
        expect(stream.forecast(origin)).toBeUndefined();
        expect(await stream.shift(origin)).toBe("Ready");
        expect(stream.stats()).toMatchObject({ providerCalls: 34, turns: 1, resumed: 9 });
        expect(active.size).toBe(25);
        expect(before.every((cell) => active.has(cell))).toBe(true);
      }
    } else {
      expect(result).toBe(action === "retired" ? "Retired" : "Failed");
      expect(admitted).toEqual(["4:5"]);
      expect(Array.from(active)).toEqual(before);
    }
    await stream.close();
    expect(stream.stats()).toMatchObject({ leases: 0, chargedBytes: 0, units: 0 });
    expect(disposed.size).toBe(stream.stats().providerCalls);
  },
);

it.each(["needed", "changed", "closed"] as const)(
  "fences a delayed private receipt when %s",
  async (action) => {
    let finish = () => {},
      called = () => {};
    const wait = new Promise<void>((r) => {
        finish = r;
      }),
      started = new Promise<void>((r) => {
        called = r;
      });
    const seen: string[] = [];
    const stream = flightWindow<SurfaceCell>({
      owner,
      frame,
      recipe,
      maxInFlight: 3,
      current: () => true,
      load: async (cell) => {
        if (cell.x === 3) {
          called();
          await wait;
        }
        return { value: cell, bytes: 64 };
      },
      show(centre) {
        seen.push(key(centre));
      },
      dispose() {},
      turnaround: { hide() {}, verify: () => Promise.resolve(true) },
    });
    const original = { x: 0, z: 0 },
      next = { x: 1, z: 0 };
    expect(await stream.shift({ x: 0, z: -1 })).toBe("Ready");
    // A lower-priority hint cannot supersede a real window whose
    // descriptors have not yet finished hashing.
    const required = stream.shift(original);
    expect(stream.forecast(next)).toBeUndefined();
    expect(await required).toBe("Ready");
    const hint = stream.forecast(next);
    await started;
    const first = stream.shift(next);
    const opposite = action === "changed" ? stream.shift({ x: -70, z: 100 }) : undefined;
    const closing = action === "closed" ? stream.close() : undefined;
    expect(seen).toEqual(["0:-1", "0:0"]);
    expect(stream.stats().running).toBeGreaterThan(0);
    expect(stream.stats().leases).toBeLessThanOrEqual(2);
    finish();
    expect(await hint).toBe(action === "needed");
    expect(await first).toBe(action === "needed" ? "Ready" : "Retired");
    if (opposite) expect(await opposite).toBe("Ready");
    if (closing) await closing;
    expect(seen).toEqual([
      "0:-1",
      "0:0",
      ...(action === "needed" ? ["1:0"] : action === "changed" ? ["-70:100"] : []),
    ]);
    expect(stream.stats().peakChargedBytes).toBeLessThanOrEqual(51 * flightCellBytes);
    await stream.close();
    expect(stream.stats()).toMatchObject({ running: 0, leases: 0, chargedBytes: 0 });
  },
);
