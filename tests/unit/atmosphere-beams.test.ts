import { describe, expect, it } from "vitest";
import { CanopyBuilder, cloudTypes, daylight, directBeam } from "@scenurgy/atmosphere-pack";
import { parseWorldSeed } from "@scenurgy/contracts";
import { cloudMotion } from "../../apps/client/rendering/atmosphere/advection";

const seed = parseWorldSeed(7813);
const map = new CanopyBuilder().build(seed, 2);
const profile = {
  latitude: 0,
  declination: 0,
  hour: 12,
  phase: 0.5,
  daySeconds: 0,
  bearing: 90,
  cloudBase: 920,
  cloudScale: 500,
  wind: 50,
  cover: 0.46,
  cloudResponse: 1,
} as const;

describe("direct irradiance under advected cloud", () => {
  it("retains the mean palette by default; avoids all lattice reads for inactive beams or uniform skies", () => {
    const source = {
      ...map,
      get noise(): Uint8Array {
        throw Error("unnecessary texture lookup");
      },
    };
    const controls = daylight.prepare();
    expect(controls.parameters.cloudResponse).toBe(0);
    expect(daylight.prepare({ cloudResponse: 1 }).sample(7)).toEqual(controls.sample(7));
    for (const options of [
      { cloudResponse: 0 },
      { cover: 0 },
      { cover: 1 },
      { hour: 0 },
      { hour: 6.1 },
    ]) {
      const field = daylight.prepare({ ...profile, ...options });
      const p = field.parameters;
      const f = field.sample(0);
      const deck = cloudMotion(map.size)(p, [0, 0, 0], 0);
      expect(directBeam(source, deck, p, f.sun, f.sunPower)).toBe(f.sunPower);
    }
  });

  it("filters deterministically over both signed axes and gives every emitter the same bounded transfer", () => {
    let trials = 0;
    for (const clouds of cloudTypes) {
      const day = daylight.prepare({ ...profile, clouds });
      const night = daylight.prepare({ ...profile, clouds, hour: 0 });
      const sun = day.sample(0),
        moon = night.sample(0);
      const { parameters: p } = day;
      const halfway = daylight.prepare({ ...p, cloudResponse: 0.5 }).parameters;
      const clear = daylight.prepare({ ...p, cover: 0 }).sample(0);
      const overcast = daylight.prepare({ ...p, cover: 1 }).sample(0);
      const motion = cloudMotion(map.size);
      const values: number[] = [];
      for (let i = -60; i <= 60; i++) {
        const here = motion(p, [i * 467.137, 0, -i * 702.049], 0);
        const solar = directBeam(map, here, p, sun.sun, sun.sunPower);
        const lunar = directBeam(map, here, p, moon.moon, moon.moonPower);
        const half = directBeam(map, here, halfway, sun.sun, sun.sunPower);
        if (
          !(
            solar >= overcast.sunPower - 1e-12 &&
            solar <= clear.sunPower + 1e-12 &&
            Math.abs(solar / sun.sunPower - lunar / moon.moonPower) < 1e-10 &&
            Math.abs(half - (solar + sun.sunPower) / 2) < 1e-11
          )
        )
          throw Error("Photometric transfer violated a source bound");
        values.push(solar);
        trials++;
      }
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.4);
    }
    expect(trials).toBe(605);
  });

  it("keeps the signed surface anchored through an arbitrary origin, wrap and LOD change", () => {
    const field = daylight.prepare({ ...profile, clouds: "cumulus" });
    const p = field.parameters,
      f = field.sample(0);
    const fine = new CanopyBuilder().build(seed, 0);
    const motion = cloudMotion(map.size);
    const local = motion(p, [19.5, 0, -123.25], 0);
    const initial = directBeam(fine, local, p, f.sun, f.sunPower);
    const period = p.cloudScale * map.size;
    // Wind advances by 40 cells in +X. Moving the eye by the same amount
    // plus independent complete periods leaves the sample unchanged.
    const remote = motion(
      p,
      [19.5 + 40 * p.cloudScale - period * 13791, 1500, -123.25 + period * 71629],
      400,
    );
    expect(directBeam(map, remote, p, f.sun, f.sunPower)).toBeCloseTo(initial, 7);
    const still = motion(
      { ...p, wind: 0 },
      [19.5 + 40 * p.cloudScale - period * 13791, 7000, -123.25 + period * 71629],
      921,
    );
    expect(directBeam(fine, still, p, f.sun, f.sunPower)).toBeCloseTo(initial, 7);
  });
});
