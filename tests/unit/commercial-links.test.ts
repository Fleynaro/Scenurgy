import { expect, it } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { towers } from "@scenurgy/buildings-pack/commercial/massing";
import { connect } from "@scenurgy/buildings-pack/commercial/links";

it("joins unequal twisted towers at supported, independently addressable landing pairs", () => {
  const p = decodeCommercial({
    floors: 14,
    twist: 147,
    taper: -0.4,
    driftX: 9,
    towers: 2,
    asymmetry: 0.36,
    bridges: 3,
    podiumFloors: 2,
  });
  const [a, b] = towers(p);
  if (!a || !b) throw Error("Missing tower");
  for (const level of [0, 1, 2]) {
    const d = new Draft(level);
    expect(connect(d, a, b)).toBeGreaterThan(0);
    const spans = d.shapes.filter((s) => s.type === "LinkDeck");
    expect(spans).toHaveLength(5);
    for (const s of spans) {
      const i = Math.round(s.center[1] / p.storeyHeight);
      expect(i).toBeLessThan(b.p.floors);
      const r = a.rings[i],
        l = b.rings[i];
      if (!r || !l) throw Error("Missing bearing");
      expect(s.center[0] - s.size[0] / 2).toBeCloseTo(
        a.x + Math.max(...r.map((v) => v[0])) + p.wallThickness,
      );
      expect(s.center[0] + s.size[0] / 2).toBeCloseTo(
        b.x + Math.min(...l.map((v) => v[0])) - p.wallThickness,
      );
      expect(s.options.solid).toBe(true);
      expect(s.size[2]).toBeGreaterThan(p.doorWidth);
    }
  }
  const section = new Draft(0);
  connect(section, a, b, 2);
  expect(section.shapes.filter((s) => s.type === "LinkDeck")).toHaveLength(2);
  expect(section.shapes.filter((s) => s.type === "LinkCanopy")).toHaveLength(0);
});
