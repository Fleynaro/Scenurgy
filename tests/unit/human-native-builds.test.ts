import { defaults } from "@scenurgy/characters-pack";
import { atlas, Sculpt } from "@scenurgy/characters-pack/studio-native";
import { expect, it } from "vitest";

type Point = ReturnType<Sculpt["position"]>;

/** @param body - Anatomical controls, no camera or wardrobe effects.
 * @returns Front relief and silhouette widths in source millimetres.
 * Always follow the same source rings, not a different set of samples
 * each time the chest or shoulder width changes. */
function measure(body: Sculpt) {
  const points = atlas().bindings.map((v) => {
    const [x, y] = body.reference(v);
    const [side, , z] = body.position(v);
    return { x: Math.abs(x), y, side: side / body.scale, z: z / body.scale, region: v.region };
  });
  const ring = (y: number, radius: number) => points.filter((p) => Math.abs(p.y - y) < radius);
  const trunk = (y: number) => ring(y, 24).filter((p) => p.x < 205);
  const width = (samples: typeof points) => {
    const values = samples.map((p) => p.side);
    return Math.max(...values) - Math.min(...values);
  };
  const front = (samples: typeof points) => Math.max(...samples.map((p) => p.z));
  const chest = ring(1275, 25);
  const pec = front(chest.filter((p) => p.x > 45 && p.x < 96));
  const arm = ring(1230, 19).filter((p) => p.region === "leftUpperArm");
  return {
    relief: pec - front(chest.filter((p) => p.x < 16)),
    groove: pec - front(ring(1210, 22).filter((p) => p.x > 45 && p.x < 96)),
    shoulders: width(ring(1370, 18)),
    arm: front(arm) - Math.min(...arm.map((p) => p.z)),
    abdomen: front(trunk(1080)),
    waist: width(trunk(1080)),
    belt: width(trunk(954)),
    hip: width(trunk(845)),
  };
}

it("relaxes the rib-cage highlight on the lean figure, not the athletic or female chest", () => {
  const lean = {
    ...defaults,
    fat: 0.02,
    muscle: 0.08,
    shoulderWidth: 0.22,
    armSize: 0.22,
    chestSize: 0.28,
    femininity: 0,
  };
  const relaxed = measure(new Sculpt(lean));
  const athletic = measure(new Sculpt({ ...lean, muscle: 0.95 }));
  expect(Math.abs(relaxed.relief)).toBeLessThan(5);
  expect(Math.abs(relaxed.groove)).toBeLessThan(6);
  expect(athletic.relief).toBeGreaterThan(13);
  expect(athletic.shoulders - relaxed.shoulders).toBeGreaterThan(40);
  expect(measure(new Sculpt({ ...lean, femininity: 1 })).relief).toBeGreaterThan(15);
});

it.each([0, 0.5, 1])("separates fat, muscle and upper-arm size at frame %s", (femininity) => {
  const base = { ...defaults, femininity };
  const lean = measure(new Sculpt({ ...base, muscle: 0.08, fat: 0.02 }));
  const full = measure(
    new Sculpt({ ...base, muscle: 0.08, fat: 0.98, waistWidth: 0.9, hipWidth: 0.76 }),
  );
  const trained = measure(new Sculpt({ ...base, muscle: 0.95, fat: 0.02 }));
  const arms = measure(new Sculpt({ ...base, muscle: 0.08, fat: 0.02, armSize: 1 }));
  expect(full.abdomen - lean.abdomen).toBeGreaterThan(80);
  expect(full.waist - lean.waist).toBeGreaterThan(110);
  // Adding two overlapping masks used to make a second shelf at the belt.
  expect(Math.abs(full.belt - full.hip)).toBeLessThan(50);
  expect(trained.arm - lean.arm).toBeGreaterThan(18);
  expect(Math.abs(trained.waist - lean.waist)).toBeLessThan(4);
  expect(arms.arm - lean.arm).toBeGreaterThan(6);
  expect(arms.abdomen).toEqual(lean.abdomen);
});

it("preserves triangle orientation through the narrowest and fullest body controls at all LODs", () => {
  const { bindings, faces } = atlas();
  const normal = (positions: readonly Point[], a: number, b: number, c: number): Point => {
    const p = positions[a],
      q = positions[b],
      r = positions[c];
    if (!p || !q || !r) throw Error("Missing native triangle corner");
    const x = q[0] - p[0],
      y = q[1] - p[1],
      z = q[2] - p[2];
    const i = r[0] - p[0],
      j = r[1] - p[1],
      k = r[2] - p[2];
    return [y * k - z * j, z * i - x * k, x * j - y * i];
  };
  for (const femininity of [0, 0.5, 1]) {
    for (const [girth, span] of [
      [0, 0],
      [1, 1],
      [0, 1],
      [1, 0],
    ] as const) {
      const body = new Sculpt({
        ...defaults,
        femininity,
        asymmetry: 0,
        fat: girth,
        muscle: girth,
        armSize: girth,
        thighSize: girth,
        calfSize: girth,
        chestSize: girth,
        waistWidth: girth,
        shoulderWidth: span,
        hipWidth: span,
      });
      const source = bindings.map((v) => body.reference(v));
      const posed = bindings.map((v) => body.position(v));
      for (const lod of [0, 1, 2] as const) {
        for (const { corners, region } of faces(lod)) {
          const [x, y, z] = normal(source, ...corners);
          const [i, j, k] = normal(posed, ...corners);
          if (!(x * i + y * j + z * k > 0))
            throw Error([femininity, girth, span, lod, region, ...corners].join("/"));
        }
      }
    }
  }
});
