import { defaults } from "@scenurgy/characters-deprecated-pack";
import { atlas, Sculpt } from "@scenurgy/characters-deprecated-pack/studio-native";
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
    return {
      x: Math.abs(x),
      y,
      side: side / body.scale,
      z: z / body.scale,
      region: v.region,
    };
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
    flank: width(trunk(905)),
    thigh: width(trunk(775)),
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
    new Sculpt({
      ...base,
      muscle: 0.08,
      fat: 0.98,
      waistWidth: 0.9,
      hipWidth: 0.76,
    }),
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

/** Sample a transverse ring below the jaw, and the top edge of the
 * clavicle between two sagittal planes, on the *edited triangles*.
 * @param body - Unposed control mix; height is divided out.
 * @returns Perimeter and vertical drop (mm); missing sections fail.
 */
function neckline(body: Sculpt) {
  const { bindings, faces } = atlas();
  const points = bindings.map((v): Point => {
    const [x, y, z] = body.position(v);
    return [x / body.scale, y / body.scale, z / body.scale];
  });
  // Half-open intervals count vertices on a cutting plane only once.
  const crosses = (a: number, b: number, plane: number) =>
    Math.min(a, b) < plane && plane <= Math.max(a, b);
  let perimeter = 0;
  const crest = (u: number) => ({ x: u, y: -Infinity });
  const inner = crest(90),
    outer = crest(165);
  for (const { corners, centre } of faces(0)) {
    if (centre[1] < 1280 || centre[1] > 1590) continue;
    const cut: (readonly [number, number])[] = [];
    for (const [i, index] of corners.entries()) {
      const next = corners[(i + 1) % 3];
      const a = points[index],
        b = next === undefined ? undefined : points[next];
      if (!a || !b) throw Error("Missing neckline corner");
      const [x, y, z] = a,
        [u, v, w] = b;
      if (crosses(y, v, 1510)) {
        const t = (1510 - y) / (v - y);
        cut.push([x + t * (u - x), z + t * (w - z)]);
      }
      for (const probe of [inner, outer]) {
        if (!crosses(x, u, probe.x)) continue;
        const height = y + ((v - y) * (probe.x - x)) / (u - x);
        if (height < 1510) probe.y = Math.max(probe.y, height);
      }
    }
    const [a, b] = cut;
    if (a && b) perimeter += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return { perimeter, drop: inner.y - outer.y };
}

it.each([0, 0.5, 1])(
  "changes the neck and shoulder slope without changing the skull on frame %s",
  (femininity) => {
    const base = { ...defaults, femininity };
    const slim = new Sculpt({ ...base, fat: 0.02, muscle: 0.08 });
    const stock = new Sculpt(base);
    const trained = new Sculpt({ ...base, muscle: 0.95, fat: 0.14 });
    const full = new Sculpt({ ...base, muscle: 0.19, fat: 0.98 });
    const small = neckline(slim),
      neutral = neckline(stock),
      strong = neckline(trained),
      padded = neckline(full);
    expect(neutral.perimeter).toBeGreaterThan(310);
    expect(small.perimeter).toBeGreaterThan(neutral.perimeter * 0.76);
    expect(small.perimeter).toBeLessThan(neutral.perimeter * 0.93);
    expect(strong.perimeter).toBeGreaterThan(neutral.perimeter * 1.03);
    expect(padded.perimeter).toBeGreaterThan(strong.perimeter);
    expect(padded.perimeter).toBeLessThan(neutral.perimeter * 1.26);
    expect(small.drop).toBeGreaterThan(1);
    expect(small.drop).toBeLessThan(neutral.drop * 0.74);
    const changed = atlas().bindings.filter((v) => {
      const [, y] = stock.reference(v);
      if (y < 1554 && !["oralCavity", "skull", "jaw", "chin"].includes(v.region)) return false;
      const ref = stock.position(v);
      // The stock shoulder binding has a faint lateral tail under the
      // jaw. Preserve that exact registration, not a frozen head in
      // world space. No additional neck or crest edits may reach it.
      return [slim, trained, full].some((f) => {
        const [x, y, z] = f.position(v);
        const shift = v.side * (v.zones.shoulder ?? 0) * (f.span() - stock.span()) * f.scale;
        return Math.abs(x - ref[0] - shift) > 1e-12 || y !== ref[1] || z !== ref[2];
      });
    });
    expect(changed.map((v) => v.id)).toEqual([]);
  },
);

it("softens the chest on a full, strong build without taking away arm volume", () => {
  const body = { ...defaults, femininity: 0, muscle: 0.92 };
  const trained = measure(new Sculpt({ ...body, fat: 0.1 }));
  const sturdy = measure(new Sculpt({ ...body, fat: 0.98 }));
  const soft = measure(new Sculpt({ ...body, fat: 0.98, muscle: 0.12 }));
  expect(sturdy.relief).toBeLessThan(0.65 * trained.relief);
  // No second waist between the belly and the upper thigh on the
  // male frame. Probe the original rings above and below the seat.
  expect(Math.abs(soft.thigh - soft.flank)).toBeLessThan(30);
  expect(sturdy.arm).toBeGreaterThan(soft.arm + 16);
  expect(sturdy.abdomen).toBeGreaterThan(trained.abdomen + 70);
});

/** Use permanent atlas IDs at the cap, rear arm, back plate, ribs and
 * trapezius rather than extrema that may jump between triangles.
 * @param f - Current continuous authored recipe.
 * @returns Edited points in canonical millimetres. */
function reliefLandmarks(f: Sculpt): readonly Point[] {
  return [8355, 9238, 8560, 8405, 7428].map((id) => {
    const v = atlas().bindings[id];
    if (!v || v.id !== id) throw Error("Missing torso landmark " + id);
    const [x, y, z] = f.position(v);
    return [x / f.scale, y / f.scale, z / f.scale];
  });
}

it.each([0, 0.5, 1])(
  "eases independently along low-tone and padding mixes on frame %s",
  (femininity) => {
    const base = { ...defaults, femininity };
    const sample = (fat: number, muscle: number) =>
      reliefLandmarks(new Sculpt({ ...base, muscle, fat }));
    for (const get of [
      (t: number) => sample(t, 0.12),
      (t: number) => sample(0.08, t),
      (t: number) => sample(0.85, t),
      (t: number) => sample(t, t),
    ]) {
      let prior = get(0),
        delta: number[] | undefined;
      for (let i = 1; i <= 256; i++) {
        const next = get(i / 256);
        const step = next.flatMap(([x, y, z], j) => {
          const from = prior[j];
          if (!from) throw Error("Missing previous torso landmark " + j);
          return [x - from[0], y - from[1], z - from[2]];
        });
        // At a 1/256 slider step the worst landmark cannot move a full mm.
        // Check the *change* in velocity too; the inherited body thickness
        // curve has a neutral tangent kink, not a switch between meshes.
        expect(Math.max(...step.map(Math.abs))).toBeLessThan(0.75);
        if (delta) {
          const changes = delta.map((d, j) => {
            const v = step[j];
            if (v === undefined) throw Error("Missing torso step " + j);
            return Math.abs(v - d);
          });
          expect(Math.max(...changes)).toBeLessThan(0.24);
        }
        prior = next;
        delta = step;
      }
    }
    const slim = measure(new Sculpt({ ...base, muscle: 0.12, fat: 0.08 }));
    const full = measure(new Sculpt({ ...base, muscle: 0.12, fat: 0.9 }));
    const trained = measure(new Sculpt({ ...base, muscle: 0.92, fat: 0.08 }));
    expect(full.waist).toBeGreaterThan(slim.waist + 58);
    expect(full.abdomen).toBeGreaterThan(slim.abdomen + 58);
    expect(trained.arm).toBeGreaterThan(slim.arm + 18);
    expect(Math.abs(trained.waist - slim.waist)).toBeLessThan(4);
  },
);

/** Intersect the positive-X side of the actual Near triangles in millimetres.
 * @param body - Current rest geometry; normalized to Studio height.
 * @returns Largest X at a horizontal station, or highest Y at fixed X.
 * A region must be eligible at all three corners to exclude the arm/torso
 * seam from the independent radial checks. */
function contour(body: Sculpt) {
  const { bindings, faces } = atlas();
  const points = bindings.map((v): Point => {
    const [x, y, z] = body.position(v);
    return [x / body.scale, y / body.scale, z / body.scale];
  });
  return (plane: number, axis: 0 | 1, section: "arm" | "ribs" | "crest") => {
    let edge = -Infinity;
    for (const { corners, centre } of faces(0)) {
      if (centre[0] < 0 || centre[1] < 1100 || centre[1] > 1513) continue;
      if (
        section !== "crest" &&
        !corners.every((id) => {
          const region = bindings[id]?.region;
          return section === "arm"
            ? region === "leftUpperArm" || region === "leftForearm"
            : region === "chest" || region === "waist";
        })
      )
        continue;
      for (let i = 0; i < 3; i++) {
        const a = points[corners[i] ?? -1],
          b = points[corners[(i + 1) % 3] ?? -1];
        if (!a || !b) throw Error("Missing contour vertex");
        if (a[axis] < plane === b[axis] < plane) continue;
        const t = (plane - a[axis]) / (b[axis] - a[axis]);
        const depth = a[2] + (b[2] - a[2]) * t;
        const ordinate = axis === 0 ? 1 : 0;
        const cut = a[ordinate] + (b[ordinate] - a[ordinate]) * t;
        if (section === "crest" && (cut >= 1510 || Math.abs(depth) >= 95)) continue;
        edge = Math.max(edge, cut);
      }
    }
    if (!Number.isFinite(edge)) throw Error("No contour at " + section + " / " + plane);
    return edge;
  };
}

it("takes the lean lat taper out below the armhole instead of moving the shoulder skeleton", () => {
  const lean = new Sculpt({
    ...defaults,
    femininity: 0,
    fat: 0.02,
    muscle: 0.08,
    chestSize: 0.28,
    armSize: 0.22,
    shoulderWidth: 0.22,
    waistWidth: 0.31,
    hipWidth: 0.28,
  });
  const cut = contour(lean);
  // Use section ratios, not uniform narrowing that would remove the
  // lower ribs too. The last silhouette was roughly 1.22 at this station.
  const taper = cut(1260, 1, "ribs") / cut(1155, 1, "ribs");
  expect(taper).toBeGreaterThan(1.08);
  expect(taper).toBeLessThan(1.18);
  // The cap has moved closer to the original acromion. The serialized
  // joint reference and explicit shoulder control still own the rig.
  expect(cut(1395, 1, "arm") - (lean.shoulder[0] + lean.span())).toBeLessThan(39);
  expect(lean.shoulder).toEqual([190, 1380, -6]);
});

it("levels the padded neck transition and smooths the upper arm without removing its girth", () => {
  const full = new Sculpt({
    ...defaults,
    femininity: 0,
    fat: 0.98,
    muscle: 0.19,
    chestSize: 0.69,
    armSize: 0.62,
    waistWidth: 0.9,
    hipWidth: 0.76,
  });
  const cut = contour(full);
  expect(cut(112, 0, "crest") - cut(166, 0, "crest")).toBeLessThan(31.5);
  const offset = (y: number) =>
    cut(y, 1, "arm") - (239 * full.shoulder[0] + 116 * (1380 - y)) / 239;
  // Compare the outer radius to interpolation of its proximal and
  // distal rings. Compensation is local: the arm is still distinctly full.
  const dip = (offset(1275) * 60 + offset(1380) * 45) / 105 - offset(1320);
  expect(dip).toBeLessThan(4.9);
  expect(cut(1230, 1, "arm") - cut(1230, 1, "ribs")).toBeGreaterThan(126);
});
