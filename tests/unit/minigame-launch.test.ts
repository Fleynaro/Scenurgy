import { afterEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { FixedClock } from "../../apps/client/games/clock";
import { openDrive, readDrive } from "../../apps/client/games/launch";
import { games, selectedGame } from "../../apps/client/games/registry";
import type { WindowRequest } from "../../apps/client/generation/gateway";

describe("bounded game time", () => {
  it("gives one second of inputs exactly 120 steps at different frame rates", () => {
    for (const frequency of [24, 30, 50, 60, 90, 120, 144, 240]) {
      const clock = new FixedClock();
      let time = 0,
        count = 0;
      for (let i = 0; i < frequency; i++) {
        count += clock.advance(1 / frequency, (dt) => {
          expect(dt).toBe(1 / 120);
          time += dt;
        });
        expect(clock.alpha).toBeGreaterThanOrEqual(0);
        expect(clock.alpha).toBeLessThan(1);
      }
      expect(count).toBe(120);
      expect(time).toBeCloseTo(1, 12);
      expect(clock.droppedSeconds).toBe(0);
    }
  });
  it("never catches up a stalled tab or a held contact lease", () => {
    const clock = new FixedClock(0.01, 4);
    const tick = vi.fn(() => true);
    expect(clock.advance(0.003, tick)).toBe(0);
    expect(clock.advance(10, tick)).toBe(4);
    expect(clock.droppedSeconds).toBeCloseTo(9.96);
    expect(clock.alpha).toBeCloseTo(0.3);
    let allowed = 1;
    expect(clock.advance(0.04, () => allowed-- > 0)).toBe(1);
    expect(allowed).toBe(-1);
    expect(clock.alpha).toBe(0);
    expect(clock.droppedSeconds).toBeCloseTo(9.993);
    expect(clock.advance(0.01, tick)).toBe(1);
    expect(tick).toHaveBeenCalledTimes(5);
    clock.reset();
    expect(clock.droppedSeconds).toBe(0);
    expect(clock.alpha).toBe(0);
  });
  it("rejects invalid time inputs before touching the solver", () => {
    const tick = vi.fn(() => true);
    for (const n of [-1, NaN, Infinity]) {
      expect(() => new FixedClock(n)).toThrow();
      expect(() => new FixedClock(0.1, n)).toThrow();
      expect(() => new FixedClock().advance(n, tick)).toThrow();
    }
    expect(() => new FixedClock(0)).toThrow();
    expect(() => new FixedClock(0.1, 65)).toThrow();
    expect(tick).not.toHaveBeenCalled();
  });
});

const focus: WindowRequest = {
  map: { version: 1, mode: "exterior", seed: 0, features: [] },
  center: { x: -6300, z: 3020 },
  radius: 1,
  lod: 0,
  hour: 0,
  horizon: 0,
};

/** Mimic two same-origin tabs with different session storage. */
function browser() {
  const store = new Map<string, string>();
  const child = {
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
    },
    location: { replace: vi.fn() },
    opener: {},
    close: vi.fn(),
  };
  const open = vi.fn(() => child);
  vi.stubGlobal("window", { open, location: { origin: "https://game.invalid" } });
  return { child, open, store };
}

describe("cold game routes and independent editor handoffs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves only a unique installed route and keeps the catalogue address distinct", () => {
    expect(selectedGame("")).toBeUndefined();
    expect(new Set(games.map((game) => game.id)).size).toBe(games.length);
    for (const game of games) {
      const url = new URL(game.href, "https://game.invalid");
      expect(url.pathname).toBe("/games.html");
      expect(selectedGame(url.search)).toBe(game);
    }
    expect(() => selectedGame("?game=drive&game=drive")).toThrow();
    expect(() => selectedGame("?game=unknown")).toThrow();
  });

  it("carries the canonical map and signed centre, not drawn or cached geometry", () => {
    const { child, store } = browser();
    const frame = { ...focus, instances: [{ meshes: new Float32Array(32) }] };
    openDrive({ world: frame });
    expect(child.opener).toBeNull();
    expect(child.location.replace).toHaveBeenCalledWith(
      "https://game.invalid/games.html?game=drive",
    );
    expect(store.size).toBe(1);
    vi.stubGlobal("window", child);
    expect(readDrive()).toEqual({ world: focus });
    expect(readDrive()).toBeUndefined();
    expect(store.size).toBe(0);
  });

  it("transfers exact editable controls and an independent geometry budget without a city", () => {
    const { child } = browser();
    const values = { lod: "near", seed: 72, shell: 0, lighting: false };
    openDrive({ values, geometryQuality: "ultra" });
    values.seed = 1;
    vi.stubGlobal("window", child);
    expect(readDrive()).toEqual({ values: { ...values, seed: 72 }, geometryQuality: "ultra" });
  });

  it("rejects a world the editor cannot drive or render, before opening any tab", () => {
    const { open } = browser();
    for (const world of [
      { ...focus, map: { ...focus.map, mode: "interior" as const } },
      { ...focus, map: { ...focus.map, seed: NaN } },
      { ...focus, hour: Infinity },
      { ...focus, center: { x: 1.1, z: 1 } },
      { ...focus, center: { x: LIMITS.pageIndex, z: 1 } },
    ])
      expect(() => {
        openDrive({ world });
      }).toThrow();
    expect(() => {
      openDrive({ values: { seed: NaN } });
    }).toThrow();
    expect(open).not.toHaveBeenCalled();
  });

  it("removes malformed handoffs before decoding; never falls back to another drive", () => {
    for (const bad of [
      "{",
      '{"geometryQuality":"hd"}',
      '{"values":{"x":[]}}',
      '{"unknown":40}',
      " ".repeat(2 * LIMITS.sourceBytes),
    ]) {
      const { store, child } = browser();
      openDrive();
      for (const key of store.keys()) store.set(key, bad);
      vi.stubGlobal("window", child);
      expect(() => readDrive()).toThrow();
      expect(readDrive()).toBeUndefined();
    }
  });

  it("hands off the exact road vehicle and bounds the passenger choice before opening a tab", () => {
    const { child, open } = browser();
    expect(() => openDrive({ model: "vehicles/motorcycle", passengers: 3 })).toThrow(/Passenger/i);
    const wrong = { model: "vehicles/aircraft" };
    expect(() => openDrive(wrong as Parameters<typeof openDrive>[0])).toThrow(/driving vehicle/i);
    expect(open).not.toHaveBeenCalled();
    openDrive({ model: "vehicles/motorcycle", values: { seed: 72 }, passengers: 1 });
    vi.stubGlobal("window", child);
    expect(readDrive()).toEqual({
      model: "vehicles/motorcycle",
      values: { seed: 72 },
      passengers: 1,
    });
  });

  it("reports blocked popups and closes incomplete destination tabs", () => {
    vi.stubGlobal("window", { location: { origin: "https://game.invalid" }, open: () => null });
    expect(() => {
      openDrive();
    }).toThrow(/new tab/u);
    const { child } = browser();
    child.sessionStorage.setItem = () => {
      throw Error("quota");
    };
    expect(() => {
      openDrive();
    }).toThrow(/transfer/u);
    expect(child.close).toHaveBeenCalledOnce();
    expect(child.location.replace).not.toHaveBeenCalled();
  });
});
