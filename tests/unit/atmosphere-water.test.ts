import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { parseWorldSeed } from "@scenurgy/contracts";
import { cloudTypes, daylight, reflectedSky } from "@scenurgy/atmosphere-pack";
import { mountAtmosphere } from "../../apps/client/rendering/atmosphere";
import { WaterLight } from "../../apps/client/rendering/atmosphere/water";

describe("water-side atmosphere", () => {
  it("retains twilight and storm cooling through polar night and high exposure without contaminating the field", () => {
    let samples = 0,
      invalid = 0;
    for (const latitude of [-90, -60, 0, 47, 90])
      for (const clouds of cloudTypes)
        for (const cover of [0, 1]) {
          for (const hour of [0, 4.7, 6, 7.1, 11.75, 13, 16.42, 17.92, 18.6, 21]) {
            const p = daylight.prepare({
              latitude,
              clouds,
              hour,
              cover,
              rayleigh: 0.4 + haze(hour),
              haze: haze(hour),
              exposure: 4,
            });
            const sky = p.sample(0),
              reflection = reflectedSky(p.parameters, sky);
            for (const channel of reflection)
              if (!Number.isFinite(channel) || channel < 0 || channel > 4.4) invalid++;
            if (
              cover === 1 &&
              clouds === "storm" &&
              reflection.some((c, i) => Math.abs(c - Number(sky.horizon[i])) > 0.09)
            )
              invalid++;
            samples++;
          }
        }
    expect({ samples, invalid }).toEqual({ samples: 500, invalid: 0 });
  });
  it("makes no cloud-kind change with zero cover, and responds to the actual solar frame", () => {
    const rgb = (hour: number, cover: number, clouds: "storm" | "cirrus") => {
      const p = daylight.prepare({ hour, cover, clouds, latitude: 0, declination: 0 });
      const sky = p.sample(0);
      const key = JSON.stringify(sky);
      const result = reflectedSky(p.parameters, sky);
      expect(JSON.stringify(sky)).toBe(key);
      return result;
    };
    const clear = rgb(12, 0, "storm");
    expect(clear).toEqual(rgb(12, 0, "cirrus"));
    expect(clear[2]).toBeGreaterThan(clear[0]);
    expect(clear[2]).toBeGreaterThan(rgb(12, 1, "storm")[2]);
    expect(clear[0]).toBeGreaterThan(rgb(0, 0, "storm")[0]);
  });
  it("keeps the same crest at signed handoffs, with edits anchored in active seconds", () => {
    const projected = new WaterLight(64);
    const p = daylight.prepare({ wind: 21 });
    const frame = p.sample(0);
    const step = (x: number, z: number, time = 0) => {
      projected.project(p.parameters, frame, [x, 0, z], time, 1, 0);
      return [...projected.phase];
    };
    const opening = step(0, 0);
    for (let i = 0; i < 12000; i++) step(-31, 81, 0.087);
    const moved = step(0, 0);
    expect(moved).not.toEqual(opening);
    let drift = 0;
    for (const [x, z, d] of [
      [0, 0, 64],
      [-3900011 * 4.3, 3900097 * 4.3, 8 * 4.3],
      [(2 ** 31 - 4) * 64, -(2 ** 31 - 6) * 64, 64],
    ] as const) {
      const before = step(x, z),
        after = step(x - d, z + d);
      for (const [i, a, b] of [
        [0, 0.4, -0.22],
        [1, 0.59, 1.86],
        [2, 1.65, -0.81],
        [3, 3.87, 8.44],
      ] as const) {
        // The mesh moved (+d,-d) in the local frame. Test the actual
        // uploaded phases modulo a turn, not the raw phase's winding.
        const cycles = Number(after[i]) + ((a - b) * d) / 64 - Number(before[i]);
        drift = Math.max(drift, Math.abs(Math.sin(Math.PI * cycles)));
      }
    }
    expect(drift).toBeLessThan(0.00002);
    expect(step(0, 0)).toEqual(moved);
    projected.project({ ...p.parameters, wind: 0 }, frame, undefined, 100, 0, 1);
    expect(projected.phase).toEqual(moved);
    projected.rewind();
    expect(step(0, 0)).toEqual(opening);
  });
  it("rejects foreign and retired viewers and allocates no reflection camera, mesh or texture", () => {
    const e = new NullEngine(),
      s = new Scene(e),
      other = new Scene(e);
    s.useRightHandedSystem = true;
    try {
      const lease = mountAtmosphere(s, { seed: parseWorldSeed(95) });
      const first = new PBRMaterial("water", s),
        second = new PBRMaterial("other", other);
      const counts = () => [
        s.textures.length,
        s.cameras.length,
        s.meshes.length,
        s.materials.length,
      ];
      const before = counts();
      expect(() => {
        lease.reflectWater(second);
      }).toThrow("scene-owned");
      lease.reflectWater(first);
      expect(counts()).toEqual(before);
      lease.dispose();
      expect(() => {
        lease.reflectWater(first);
      }).toThrow("live");
    } finally {
      s.dispose();
      other.dispose();
      e.dispose();
    }
  });
});
/** @param hour - A deterministic sequence input, not a weather rule. @returns A legal aerosol amount. */
function haze(hour: number) {
  return 0.5 + 0.5 * Math.sin(31 * hour);
}
