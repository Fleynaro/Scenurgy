import { describe, expect, it } from "vitest";
import { buildStadium } from "@scenurgy/buildings-pack/stadium";
import { outline, stadiumEnvelope } from "@scenurgy/buildings-pack/stadium/layout";
import { decodeStadium } from "@scenurgy/buildings-pack/stadium/parameters";

describe("shared stadium geometry", () => {
  it("keeps the interior corner of the rectangular pitch inside its bowl", () => {
    const p = decodeStadium({ rounding: 1, fieldWidth: 35, fieldLength: 64,
      runoff: 3, trackWidth: 0, promenade: 4 });
    const [x, y, z] = outline(p, 0, Math.PI / 4);
    expect(y).toBe(0);
    expect(x).toBeCloseTo(p.fieldWidth / 2 + p.runoff);
    expect(z).toBeCloseTo(p.fieldLength / 2 + p.runoff);
    expect(stadiumEnvelope({ ...p, trackWidth: 5 }).width - stadiumEnvelope(p).width).toBeCloseTo(10);
  });

  it("builds distinct field, walkway and seat surfaces and saves work at Far", () => {
    const p = decodeStadium({});
    const near = buildStadium(p, 0);
    const far = buildStadium(p, 2);
    expect(buildStadium(p, 0, true).fracture).toBeDefined();
    const names = near.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
    expect(names).toContain("pitch.turf");
    expect(names).toContain("access.walk.0");
    expect(names).toContain("stand.sector.1.tier.0.bench");
    expect(names).not.toContain("stand.sector.0.tier.0.bench");
    const meshCost = (a: typeof near) => a.meshes.reduce((sum, m) => sum + m.indices.length, 0);
    expect(meshCost(near)).toBeGreaterThan(2 * meshCost(far));
  });
});
