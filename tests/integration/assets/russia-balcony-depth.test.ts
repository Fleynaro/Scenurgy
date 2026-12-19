import { expect, it } from "vitest";
import {
  decodeBlock,
  decodeBrezhnevka,
  decodeStalinka,
  surveyBrezhnevka,
  surveyKhrushchyovka,
  surveyStalinka,
} from "@scenurgy/russia-pack/urban";
import type { Shape } from "@scenurgy/buildings-pack/houses/draft";

function witness(shapes: readonly Shape[], id: string) {
  const s = shapes.find((q) => q.id === id);
  if (!s) throw Error("Missing housing feature: " + id);
  return s;
}

it("closes each balcony on both sides in a city view without adding proxy boxes", () => {
  const p = decodeBlock({
    sections: 1, bays: 2, floors: 4, frontRate: 1, rearRate: 1,
    interval: 1, offset: 0, enclosure: 1, projection: 1.45, transoms: 1,
  });
  const shapes = surveyKhrushchyovka(p, 51, 2).d.shapes;
  const enclosures = shapes.filter((q) => q.id.endsWith(".balcony.front"));
  for (const elevation of ["front", "rear"]) {
    const windows = enclosures.filter((s) => s.id.startsWith(elevation + "."));
    expect(windows.length).toBeGreaterThan(0);
    for (const s of windows) {
      const owner = s.id.slice(0, -6);
      const sign = elevation === "front" ? 1 : -1;
      const guard = witness(shapes, owner + ".guard");
      expect(guard.points).toHaveLength(4);
      expect(s.points).toHaveLength(4);
      for (const side of ["left", "right"]) {
        for (const suffix of ["", "Guard"]) {
          const q = witness(shapes, owner + "." + side + suffix);
          const plane = suffix ? guard : s;
          if (!q.points || !plane.points || !q.outward) throw Error("Expected side shell");
          expect(q.type).toBe(plane.type);
          expect(q.finish).toBe(plane.finish);
          expect(q.center[1]).toBeCloseTo(plane.center[1]);
          expect(q.outward[0]).toBeCloseTo(sign * (side === "left" ? -1 : 1));
          expect(plane.points.some(([x]) => Math.abs(x - q.center[0]) < 1e-6)).toBe(true);
          expect(q.points.some((v) => Math.abs(v[2] - plane.center[2]) < 1e-6)).toBe(true);
          expect(q.points.some((v) => Math.abs(v[2] - sign * p.depth / 2) < 1e-6)).toBe(true);
        }
      }
      expect(witness(shapes, owner + ".light").points).toHaveLength(4);
      expect(witness(shapes, owner + ".head").points).toHaveLength(4);
    }
  }
});

it("keeps the actual casings and transom schedule rather than painting frames on glass", () => {
  const k = surveyKhrushchyovka(decodeBlock({
    sections: 1, frontRate: 0, replacement: 1,
  }), 312, 2).d.shapes;
  for (const side of ["bottom", "top", "right", "left"]) {
    const part = witness(k, "front.s0.f1.left1.window." + side);
    expect(part.finish).toBe("trim");
    expect(part.points).toHaveLength(4);
  }
  const l = surveyBrezhnevka(decodeBrezhnevka({
    sections: 1, phase: 0, stride: 1, glazing: 1, ventilators: 1, replacement: 0,
  }), 511, 2).d.shapes;
  expect(l.some((s) => s.id.endsWith(".loggia.header") && s.points)).toBe(true);
  expect(l.some((s) => s.id.endsWith(".loggia.fanlight") && s.finish === "wood")).toBe(true);
  expect(l.filter((s) => s.id.endsWith(".window.frame")).length).toBeGreaterThan(3);
  const c = surveyStalinka(decodeStalinka({
    sections: 1, stackSpacing: 0, fanlights: 1, replacement: 1,
  }), 481, 2).d.shapes;
  const frame = c.find((s) => s.id.endsWith(".window.frame"));
  if (!frame) throw Error("No classic window");
  expect(c.filter((s) => s.id === frame.id).length).toBeGreaterThanOrEqual(6);
});
