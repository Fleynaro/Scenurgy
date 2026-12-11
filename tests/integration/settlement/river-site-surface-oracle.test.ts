import { describe, expect, it } from "vitest";
import { measureSweep, sweptSection } from "./river-site-surface-oracle";

// This implements only a negative-control for the test oracle, not a synthetic World/generation
// fixture. Both the single sloped support plane and its clipped heights have closed-form answers.
describe("full-width road oracle against emitted triangles", () => {
  const bed = {
    positions: new Float32Array([0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4, 0]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
  it("retains a sloping rear cap a centre ray would miss and separates tangency from no contact", () => {
    // The surveyed reference plane is y=x, so y extrema equal the clipped X interval. The seam
    // on its diagonal is not double-counted; both triangles contribute to the rectangle area.
    const sweep = sweptSection({ xMm: 1000, zMm: 2000 }, { xMm: 3000, zMm: 2000 }, 500, true);
    expect(sweep).toEqual({ minX: 0.5, maxX: 3, minZ: 1.5, maxZ: 2.5 });
    expect(measureSweep(bed, sweep)).toEqual({ areaM2: 2.5, lowM: 0.5, highM: 3, contacts: 2 });
    const edge = measureSweep(bed, { minX: 4, maxX: 5, minZ: 1, maxZ: 2 });
    expect(edge.contacts).toBeGreaterThan(0);
    expect(edge.areaM2).toBe(0);
    expect(measureSweep(bed, { minX: 4.001, maxX: 5, minZ: 1, maxZ: 2 }).contacts).toBe(0);
  });
});
