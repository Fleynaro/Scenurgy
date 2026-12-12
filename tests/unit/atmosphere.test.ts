import { describe, expect, it } from "vitest";
import { cloudTypes, daylight, skyRanges } from "@scenurgy/atmosphere-pack";
import type { Vec3 } from "@scenurgy/contracts";

/** @param a - First unit direction. @param b - Second.
 * @returns Their angular cosine independently of the pack's orbital basis. */
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe("observer sky, independent of World facts and camera history", () => {
  it("resolves the sun at equinox and rotates the frame about +Y", () => {
    const at = (hour: number, north = 0) =>
      daylight.prepare({ hour, north, latitude: 0, declination: 0 }).sample(0);
    expect(at(6).sun[0]).toBeCloseTo(1, 13);
    expect(at(12).sun[1]).toBeCloseTo(1, 13);
    expect(at(18).sun[0]).toBeCloseTo(-1, 13);
    expect(at(6, 90).sun[2]).toBeCloseTo(1, 13);
    expect(at(6, 90).pole[0]).toBeCloseTo(1, 13);
    expect(at(0)).toEqual(at(24));
  });

  it("preserves phase, solar declination, unit length and finiteness at the poles too", () => {
    let cases = 0;
    for (const latitude of [-90, -55.5, 0, 66.5, 90])
      for (const declination of [-90, -23.44, 0, 23.44, 90])
        for (const hour of [0, 5.999, 12, 18, 23.99])
          for (const phase of [0, 0.25, 0.5, 0.87]) {
            const f = daylight.prepare({ latitude, declination, phase, hour, north: 37 }).sample(0);
            for (const direction of [f.sun, f.moon, f.pole, f.lunarPole]) {
              expect(Math.hypot(...direction)).toBeCloseTo(1, 13);
            }
            expect(dot(f.lunarPole, f.sun)).toBeCloseTo(0, 13);
            expect(dot(f.lunarPole, f.moon)).toBeCloseTo(0, 13);
            expect(dot(f.sun, f.pole)).toBeCloseTo(Math.sin((declination * Math.PI) / 180), 13);
            expect(dot(f.sun, f.moon)).toBeCloseTo(Math.cos(phase * 2 * Math.PI), 13);
            expect(Object.values(f).flat().every(Number.isFinite)).toBe(true);
            cases++;
          }
    expect(cases).toBe(500);
  });

  it("keeps the satellite's orientation through conjunction and opposition", () => {
    for (const latitude of [-90, -38, 0, 72, 90]) {
      for (const declination of [-90, 0, 19.4, 90]) {
        const at = (phase: number) =>
          daylight.prepare({ latitude, declination, north: -94, hour: 4.2, phase }).sample(0);
        const ref = at(0);
        for (const phase of [1e-9, 0.499999999, 0.5, 0.500000001, 0.999999999, 1])
          expect(at(phase).lunarPole).toEqual(ref.lunarPole);
      }
    }
  });

  it("allows polar day and night and moves the direct source below the horizon", () => {
    const north = { latitude: 89, declination: 23 };
    expect(daylight.prepare({ ...north, hour: 0 }).sample(0).sunPower).toBeGreaterThan(0);
    const night = daylight.prepare({ ...north, hour: 12, declination: -23, phase: 0.5 }).sample(0);
    expect(night.sunPower).toBe(0);
    expect(night.moonPower).toBeGreaterThan(0);
    expect(
      daylight.prepare({ ...north, hour: 12, declination: -23, phase: 0 }).sample(0).moonPower,
    ).toBe(0);
  });

  it("attenuates blue more at low angles and fog to 2% at the chosen distance", () => {
    const view = (hour: number, visibility: number) =>
      daylight.prepare({ hour, visibility, latitude: 0, declination: 0 }).sample(0);
    const low = view(6.2, 2000),
      high = view(12, 2000);
    expect(low.sunColour[0] / high.sunColour[0]).toBeGreaterThan(
      low.sunColour[2] / high.sunColour[2],
    );
    expect(Math.exp(-2000 * low.extinction)).toBeCloseTo(0.02, 13);
    expect(view(12, 20).sunPower).toBeLessThan(high.sunPower);
    expect(view(6, 2000).twilight).toBeGreaterThan(0.9);
    for (const clouds of cloudTypes) {
      const power = (cover: number) => daylight.prepare({ clouds, cover }).sample(0).sunPower;
      expect(power(0)).toBeGreaterThan(power(1));
    }
  });

  it("darkens the common fog and sky horizon progressively under a storm bank", () => {
    for (const hour of [0, 5.7, 6.2, 12, 18.5, 22])
      for (const haze of [0, 0.68, 1]) {
        const profile = { hour, haze, latitude: 0, declination: 0 };
        const clear = daylight.prepare({ ...profile, clouds: "cirrus", cover: 0 }).sample(0);
        let previous = Infinity;
        for (const cover of [0, 0.18, 0.57, 0.93, 1]) {
          const sky = daylight.prepare({ ...profile, clouds: "storm", cover }).sample(0);
          if (!cover) expect(sky).toEqual(clear);
          const total = sky.horizon.reduce((a, b) => a + b);
          expect(total).toBeLessThan(previous);
          expect(sky.extinction).toBe(clear.extinction);
          expect(sky.horizon.every((c) => c > 0)).toBe(true);
          previous = total;
        }
      }
  });

  it("seeks without accumulation, keeps midnight continuous and isolates settings", () => {
    const initial = { hour: 0, daySeconds: 90 };
    const field = daylight.prepare(initial);
    initial.hour = 10;
    expect(field.sample(0)).toEqual(field.sample(900));
    expect(dot(field.sample(89.999999).sun, field.sample(0).sun)).toBeCloseTo(1, 12);
    const paused = daylight.prepare({ daySeconds: 0 });
    expect(paused.sample(0)).toEqual(paused.sample(Number.MAX_VALUE));
    expect(Object.isFrozen(field.parameters)).toBe(true);
    for (const time of [-0.01, NaN, Infinity]) expect(() => field.sample(time)).toThrow();
  });

  it("rejects incorrect fields and non-finite values at the admission boundary", () => {
    for (const [key, [low, high]] of Object.entries(skyRanges)) {
      for (const value of [low - 1, high + 1, NaN, Infinity, null, undefined, "1"]) {
        expect(() => daylight.prepare({ [key]: value })).toThrow(key);
      }
      for (const value of [low, high])
        expect(() => daylight.prepare({ [key]: value })).not.toThrow();
    }
    for (const key of ["clouds", "hourly", "__proto__", "constructor"]) {
      expect(() => daylight.prepare({ [key]: "bad" })).toThrow();
    }
  });
});
