import { describe, expect, it } from "vitest";
import {
  fixtureValues,
  periodLightPoint,
  periodLightPower,
  periodStock,
  shelteredBrazier,
  wallLantern,
  type PeriodLightMode,
} from "@scenurgy/indoor-props-pack/period-lights";
import {
  prepareGalleryLightRig,
  validateGalleryLightControls,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";

const levels = [0, 1, 2] as const;

/** Read a real indexed leaf cap rather than the outer case or its proxy. */
function leaf(meshes: readonly GalleryMesh[], name: string) {
  const b = {
    x0: Infinity,
    y0: Infinity,
    z0: Infinity,
    x1: -Infinity,
    y1: -Infinity,
    z1: -Infinity,
  };
  for (const m of meshes)
    for (const r of m.surfaces ?? []) {
      if (r.part !== name) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const j = 3 * Number(m.indices[i]),
          x = Number(m.positions[j]),
          y = Number(m.positions[j + 1]),
          z = Number(m.positions[j + 2]);
        if (!Number.isFinite(x + y + z)) throw Error("Invalid fixture indices");
        b.x0 = Math.min(b.x0, x);
        b.x1 = Math.max(b.x1, x);
        b.y0 = Math.min(b.y0, y);
        b.y1 = Math.max(b.y1, y);
        b.z0 = Math.min(b.z0, z);
        b.z1 = Math.max(b.z1, z);
      }
    }
  return b;
}

describe("Medieval practical stock and contacts", () => {
  it("measures a proper outward wall seat and verifies head / cage clearance at all tiers", () => {
    for (const mountHeight of [2300, 2880, 3460])
      for (const lod of levels) {
        const { meshes, params, seat } = periodStock("wall-oil-lantern", lod, {
          mountHeight,
          plateHeight: 317,
          plateWidth: 162,
          arm: 45,
          depth: 106,
          width: 236,
          flame: 58,
        });
        const light = periodLightPoint(params),
          b = leaf(meshes, "mount.bearing");
        if (!seat || !light) throw Error("Missing lantern contract");
        expect(seat.normal).toEqual([0, 0, 1]);
        expect((b.y0 + b.y1) / 2).toBeCloseTo(mountHeight * 0.001, 6);
        expect((b.x1 - b.x0) / 2).toBeCloseTo(seat.half[0], 6);
        expect((b.y1 - b.y0) / 2).toBeCloseTo(seat.half[1], 6);
        expect(b.z0).toBe(0);
        expect(b.z1).toBeCloseTo(0.016, 6);
        const flame = leaf(meshes, "fire.flame"),
          back = leaf(meshes, "pane.front-1");
        expect(flame.z0).toBeGreaterThan(back.z1);
        expect(light.y).toBeGreaterThan(flame.y0);
        expect(light.y).toBeLessThan(leaf(meshes, "fire.tip").y1);
        for (const m of meshes)
          for (let n = 0; n < m.positions.length; n += 3) {
            expect(Number(m.positions[n + 2])).toBeGreaterThanOrEqual(-0.000001);
            expect(Number(m.positions[n + 2])).toBeLessThanOrEqual(seat.reach + 0.000001);
            expect(Number(m.positions[n + 1])).toBeGreaterThanOrEqual(2.1);
          }
      }
  });
  it("keeps dark, automatic and lit projection distinct without painting the case", () => {
    for (const kind of ["wall-oil-lantern", "sheltered-brazier"] as const)
      for (const lightMode of ["auto", "on", "off"] as const) {
        const { meshes, params } = periodStock(kind, 0, { lightMode, brightness: 0.63 });
        const data = periodLightPoint(params);
        if (!data) throw Error("Missing practical");
        const parts = meshes.filter((m) => m.surfaces?.some((s) => s.part === data.part));
        expect(parts).toHaveLength(lightMode === "off" ? 0 : 1);
        for (const m of meshes) {
          expect((m.emission ?? 0) > 0).toBe(parts.includes(m) && lightMode === "on");
          if (parts.includes(m)) expect(m.opacity).toBe(lightMode === "on" ? 1 : 0);
        }
        expect(periodLightPower(lightMode, 0, 0.63)).toBe(lightMode === "on" ? 0.63 : 0);
        expect(periodLightPower(lightMode, 1, 0.63)).toBe(lightMode === "off" ? 0 : 0.63);
      }
    expect(periodLightPower("auto", 0.5, 0.86)).toBe(0.43);
    expect(periodLightPower("auto", NaN, 0.5)).toBe(0);
    for (const mode of ["auto", "on", "off"] as const) {
      const { meshes, params } = periodStock("sheltered-brazier", 2, {
        lightMode: mode,
        brightness: 0,
      });
      expect(params.brightness).toBe(0);
      expect(meshes.some((m) => m.surfaces?.some((s) => s.part === "fire.coals"))).toBe(false);
      expect(leaf(meshes, "fire.ash").y1).toBeGreaterThan(0);
    }
  });
  it("reuses the installed SDK logic for a named dormant emitter, never the glass", () => {
    for (const card of [wallLantern, shelteredBrazier])
      for (const lod of levels) {
        const values = card.presets[0]?.values;
        if (!values) throw Error("Lost stock example");
        const m = card.build({ ...values, lod, brightness: 0 });
        const ownerSet = new Set(m.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []));
        expect(m.stage?.lights).toHaveLength(0);
        expect(m.lightControls?.[0]).toMatchObject({
          kind: "light",
          initial: 0,
          hideWhenOff: true,
        });
        expect(m.lightControls?.[0]?.lens).toMatch(/^fire\./);

        const standby = prepareGalleryLightRig(m);
        expect(standby.stage?.lights).toHaveLength(1);
        validateGalleryLightControls(standby, ownerSet);
      }
  });
  it("remains small and progressive at large admitted sizes, with individual fixture owners", () => {
    for (const kind of ["wall-oil-lantern", "sheltered-brazier"] as const) {
      let prev = Infinity;
      for (const lod of levels) {
        const { meshes } = periodStock(
          kind,
          lod,
          kind === "wall-oil-lantern"
            ? { width: 236, height: 342, depth: 215, lightMode: "on", ventCount: 11, crossbars: 3 }
            : { radius: 337, bowl: 187, stand: 294, legs: 4, vents: 9, lightMode: "on" },
        );
        const n = meshes.reduce((a, m) => a + m.indices.length / 3, 0);
        expect(n).toBeLessThan(prev);
        expect(meshes.length).toBeLessThanOrEqual(7);
        expect(n).toBeLessThan(5600);
        for (const m of meshes) {
          expect(m.indices.every((i) => i * 3 + 2 < m.positions.length)).toBe(true);
          expect(
            m.surfaces?.every((s) =>
              Boolean(s.part && s.partType && (s.substance || m.material === "glow")),
            ),
          ).toBe(true);
        }
        prev = n;
      }
    }
  });
  it("rejects malformed ratings, fake power dials and physically undersized seats", () => {
    expect(periodLightPoint({ periodLight: true })).toBeUndefined();
    const invalid = "dynamicBulb" as PeriodLightMode;
    expect(() => fixtureValues("wall-oil-lantern", { lightMode: invalid })).toThrow();
    expect(() => fixtureValues("wall-oil-lantern", { plateWidth: 12 })).toThrow();
    expect(() => fixtureValues("wall-oil-lantern", { mountHeight: 2240 })).toThrow();
    expect(() => fixtureValues("wall-oil-lantern", { lightColor: 0x1688ff })).toThrow();
    expect(() => fixtureValues("sheltered-brazier", { mountHeight: 2800 })).toThrow();
  });
});
