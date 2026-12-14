import { describe, expect, it } from "vitest";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import gallery from "@scenurgy/furniture-pack/gallery";

/** Collect precise owner ranges even when distinct moving and static stock
 * share the same PBR draw. Individual materials are not mechanism targets. */
function trace(model: GalleryModel) {
  return model.meshes.flatMap((draw) =>
    (draw.surfaces ?? [{ part: draw.part, firstIndex: 0, indexCount: draw.indices.length }]).map(
      (range) => ({ draw, ...range }),
    ),
  );
}

async function build(id: string, edits: GalleryValues = {}) {
  const builder = gallery.find((card) => card.id === id);
  const initial = builder?.presets[0]?.values;
  if (!builder || !initial) throw new RangeError("Missing furniture fixture");
  return builder.build({ ...initial, ...edits });
}

function controls(model: GalleryModel) {
  validateMechanismManifest(model.mechanisms, new Set(trace(model).map(({ part }) => part)));
  return model.mechanisms;
}

function point(v: Vec3, pose: MechanismPose | undefined): Vec3 {
  if (!pose) return v;
  const [x, y, z, w] = pose.rotation,
    [vx, vy, vz] = v;
  const a = 2 * (y * vz - z * vy),
    b = 2 * (z * vx - x * vz),
    c = 2 * (x * vy - y * vx);
  return [
    vx + w * a + y * c - z * b + pose.translation[0],
    vy + w * b + z * a - x * c + pose.translation[1],
    vz + w * c + x * b - y * a + pose.translation[2],
  ];
}

/** A ray from above, outside the closed carcass. Read the real posed
 * triangles and semantic owner, not nominal bounds, material or a proxy. */
function ray(model: GalleryModel, poses: readonly MechanismPose[], X: number, Z: number) {
  let highest = -Infinity,
    owner: string | undefined;
  const byPart = new Map(poses.map((pose) => [pose.part, pose]));
  for (const { draw, firstIndex, indexCount, part } of trace(model)) {
    const v = (i: number) => {
      const pos = 3 * (draw.indices[i] ?? NaN);
      return point(
        [
          draw.positions[pos] ?? NaN,
          draw.positions[pos + 1] ?? NaN,
          draw.positions[pos + 2] ?? NaN,
        ],
        byPart.get(part),
      );
    };
    for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
      const [x, y, z] = v(i),
        [a, b, c] = v(i + 1),
        [d, e, f] = v(i + 2);
      const area = (a - x) * (f - z) - (d - x) * (c - z);
      if (Math.abs(area) < 1e-10) continue;
      const u = ((X - x) * (f - z) - (Z - z) * (d - x)) / area,
        v2 = ((a - x) * (Z - z) - (c - z) * (X - x)) / area;
      if (u < 0 || v2 < 0 || u + v2 > 1) continue;
      const Y = y + (b - y) * u + (e - y) * v2;
      if (Y > highest) {
        highest = Y;
        owner = part;
      }
    }
  }
  return owner;
}

describe("Furniture runtime storage joinery", () => {
  it.each(["near", "mid", "far"])(
    "exposes only the selected drawer's real tray at %s",
    async (lod) => {
      const model = await build("dresser", { open: 0, lod });
      const binding = controls(model);
      const [left, right] = binding.controls;
      if (!left || !right) throw new RangeError("Expected independent drawers");
      expect(left.path).toEqual(["drawer", "tier", "0", "0"]);
      expect(right.path).toEqual(["drawer", "tier", "0", "1"]);
      const state = createMechanismState(binding),
        before = state.poses(0);
      const first = left.outputs[0];
      if (first?.kind !== "translate") throw new Error("Expected sliding tray");
      // Dressers defaults: two top bays, overall depth 0.52m. A sample
      // halfway into the extended travel lands in the open empty liner.
      const z = 0.52 * 0.49 + first.delta[2] * 0.5;
      expect(ray(model, before, -0.265, z)).toBeUndefined();
      const positions = model.meshes.map(({ positions }) => positions.slice());
      state.setTarget(left, 1, 0);
      const after = state.poses(left.durationTicks);
      expect(ray(model, after, -0.265, z)).toBe("bottom.tier.0.0");
      expect(ray(model, after, 0.265, z)).toBeUndefined();
      expect(ray(model, after, 0, 0)).toBe("top.cap");
      expect(
        after
          .filter((pose, i) => pose.translation[2] !== before[i]?.translation[2])
          .map((pose) => pose.part),
      ).toEqual(left.outputs.map((output) => output.part));
      expect(model.meshes.map(({ positions }) => positions)).toEqual(positions);
    },
  );

  it.each(["near", "mid", "far"])("rotates only the chosen cabinet leaf at %s", async (lod) => {
    const model = await build("wardrobe", { opening: 0, lod });
    const binding = controls(model);
    const [left, right] = binding.controls;
    if (!left || !right) throw new RangeError("Expected two hinged leaves");
    const state = createMechanismState(binding),
      initial = state.poses(0);
    const stationary = trace(model).map(({ part }) => part);
    if (lod !== "far") expect(stationary).toContain("hinge.hanging.0.left");
    expect(stationary).toContain("door.hanging.1");
    expect(left.outputs.some((output) => output.part.startsWith("knob.") || lod === "far")).toBe(
      true,
    );
    state.setTarget(left, 0.7, 10);
    const moving = state
      .poses(60)
      .filter((pose, i) => pose.rotation[1] !== initial[i]?.rotation[1]);
    expect(moving.map((pose) => pose.part)).toEqual(left.outputs.map((out) => out.part));
    expect(moving.every(({ part }) => !part.startsWith("hinge.") && !part.endsWith(".case"))).toBe(
      true,
    );
    expect(state.read(right, 60).current).toBe(0);
    // Probe the actual panel corner relative to the unrotated pivot; it
    // swings toward the front (+Z), not through shelves inside the case.
    const first = left.outputs.find((out) => out.part === "door.hanging.0");
    const pose = moving.find((item) => item.part === "door.hanging.0");
    if (first?.kind !== "hinge" || !pose) throw new Error("Missing hinged slab");
    const [x, y, z] = first.pivot;
    expect(point([x + 0.25, y, z], pose)[2]).toBeGreaterThan(z + 0.17);
  });

  it.each([
    ["dresser", 5],
    ["wardrobe", 2],
    ["nightstand", 1],
    ["sideboard", 7],
    ["china-cabinet", 4],
    ["bookcase", 2],
  ] as const)("offers exact %s storage controls in all three LODs", async (id, expected) => {
    for (const lod of ["near", "mid", "far"]) {
      const binding = controls(await build(id, { lod }));
      expect(binding.controls.length).toBe(expected);
      expect(new Set(binding.controls.map((control) => JSON.stringify(control.path))).size).toBe(
        expected,
      );
    }
  });

  it("does not invent mechanisms on open-only or unmodified stock", async () => {
    expect((await build("bookcase", { doors: 0 })).mechanisms).toBeUndefined();
    expect((await build("coffee-table")).mechanisms).toBeUndefined();
    expect((await build("wine-rack")).mechanisms).toBeUndefined();
  });
});

it.each(["near", "mid", "far"])(
  "pulls a complete steel drawer independently at %s",
  async (lod) => {
    const before = await build("filing-cabinet", { rows: 5, target: 0.25, travel: 0.25, lod });
    const after = await build("filing-cabinet", { rows: 5, target: 0.25, travel: 0.67, lod });
    const binding = controls(before);
    expect(binding.controls).toHaveLength(5);
    const drawer = binding.controls.find(({ path }) => path?.join("/") === "drawer/1");
    if (!drawer) throw Error("Missing selected file drawer");
    expect(drawer.outputs.some(({ part }) => part === "bottom.file.1")).toBe(true);
    expect(binding.controls[0]?.outputs.some(({ part }) => part === "bottom.file.0")).toBe(true);
    const state = createMechanismState(binding);
    state.setTarget(drawer, 0.67 / 0.72, 0);
    const output = state.poses(60);
    const other = output.filter(({ part }) => !drawer.outputs.some((v) => v.part === part));
    expect(other.every(({ translation }) => translation.every((v) => v === 0))).toBe(true);
    precisePose(before, after, output, new Set(drawer.outputs.map(({ part }) => part)));
  },
);

it.each(["near", "mid", "far"])(
  "lifts a linen chest's lid, not fixed straps, at %s",
  async (lod) => {
    const before = await build("linen-chest", { bands: 4, opening: 27, lod });
    const after = await build("linen-chest", { bands: 4, opening: 79, lod });
    const binding = controls(before);
    const lid = binding.controls[0];
    if (!lid) throw Error("Missing lid");
    expect(lid.outputs.map(({ part }) => part)).toContain("lid.panel");
    expect(
      lid.outputs.every(
        ({ part }) => !part.startsWith("band.front.") && !part.startsWith("hinge."),
      ),
    ).toBe(true);
    const state = createMechanismState(binding);
    state.setTarget(lid, 79 / 105, 0);
    precisePose(before, after, state.poses(60), new Set(lid.outputs.map(({ part }) => part)));
  },
);

/** Compare the same ordered triangles at an independently authored opening. */
function precisePose(
  before: GalleryModel,
  after: GalleryModel,
  poses: readonly MechanismPose[],
  ids: Set<string>,
) {
  const byPart = new Map(poses.map((pose) => [pose.part, pose]));
  const native = new Map(trace(after).map((r) => [r.part, r]));
  let matched = 0,
    max = 0;
  for (const r of trace(before)) {
    if (!ids.has(r.part)) continue;
    const b = native.get(r.part);
    if (!b) throw Error("Missing authored stock");
    expect(r.indexCount).toBe(b.indexCount);
    const get = (record: typeof r, i: number): Vec3 => {
      const at = 3 * (record.draw.indices[record.firstIndex + i] ?? NaN);
      const p = record.draw.positions;
      return [p[at] ?? NaN, p[at + 1] ?? NaN, p[at + 2] ?? NaN];
    };
    for (let i = 0; i < r.indexCount; i++) {
      const p = point(get(r, i), byPart.get(r.part));
      const q = get(b, i);
      max = Math.max(max, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      matched++;
    }
  }
  expect(matched).toBeGreaterThan(20);
  expect(max).toBeLessThan(0.00001);
}

// A tray authored shut must match an independently composed open sample
// down to the triangle, including small handles, bottom and rear liner.
// Check all siblings too; moving the entire bank would fool a front-only test.
it.each([
  ["console", "open", "drawer/bay/0", 2],
  ["writing-desk", "open", "drawer/pedestal/0", 3],
  ["dressing-table", "open", "drawer/face/1", 3],
  ["kitchen-island", "left", "drawer/bank/0", 5],
  ["kitchen-island", "opening", "door/store/0", 5],
] as const)(
  "matches an independent %s %s build without displacing siblings",
  async (id, field, path, expected) => {
    for (const lod of ["near", "mid", "far"]) {
      const before = await build(id, { lod, [field]: 0 });
      const after = await build(id, { lod, [field]: field === "opening" ? 49 : 0.53 });
      const binding = controls(before);
      expect(binding.controls).toHaveLength(expected);
      const control = binding.controls.find((item) => item.path?.join("/") === path);
      const comparison = controls(after).controls.find((item) => item.path?.join("/") === path);
      if (!control || !comparison) throw Error("Missing independent child");
      expect(control.initial).toBe(0);
      expect(comparison.initial).toBeGreaterThan(0.4);
      const state = createMechanismState(binding);
      state.setTarget(control, comparison.initial, 0);
      const poses = state.poses(control.durationTicks);
      precisePose(before, after, poses, new Set(trace(before).map(({ part }) => part)));
      const ids = new Set(control.outputs.map((out) => out.part));
      for (const other of binding.controls)
        if (other !== control) {
          expect(other.outputs.some((out) => ids.has(out.part))).toBe(false);
          expect(state.read(other, control.durationTicks).current).toBe(other.initial);
        }
    }
  },
);

it.each(["near", "mid", "far"])(
  "keeps the drafting axle fixed throughout the full %s inclination range",
  async (lod) => {
    const before = await build("drafting-table", { lod, tilt: 5 });
    const after = await build("drafting-table", { lod, tilt: 52 });
    const binding = controls(before),
      control = binding.controls[0];
    if (!control) throw Error("Missing board tilt");
    expect(control.initial).toBe(0);
    expect(control.outputs.some(({ part }) => part === "top.board")).toBe(true);
    expect(
      control.outputs.every(({ part }) => !part.startsWith("brace.") && !part.startsWith("axle.")),
    ).toBe(true);
    const state = createMechanismState(binding);
    state.setTarget(control, 1, 0);
    precisePose(
      before,
      after,
      state.poses(control.durationTicks),
      new Set(trace(before).map(({ part }) => part)),
    );
  },
);

it.each(["near", "mid", "far"])(
  "rocks the entire %s cheval glass about a real off-centre shaft",
  async (lod) => {
    const mirror = await build("cheval-mirror", { lod, shaft: 0.76, height: 1.5 });
    const binding = controls(mirror),
      control = binding.controls[0];
    if (!control) throw Error("Missing mirror tilt");
    expect(control.outputs).toHaveLength(5);
    for (const target of [0, 1]) {
      const state = createMechanismState(binding);
      state.setTarget(control, target, 0);
      for (const pose of state.poses(control.durationTicks)) {
        expect(pose.part).toMatch(/^(mirror|stile|rail)\./u);
        const pin: Vec3 = [0.24, 1.14, 0];
        expect(point(pin, pose)[1]).toBeCloseTo(pin[1], 7);
        expect(point(pin, pose)[2]).toBeCloseTo(pin[2], 7);
        expect(point([0, 1.34, 0], pose)[2]).toBeCloseTo(
          (target === 0 ? -1 : 1) * 0.2 * Math.sin(Math.PI / 10),
          7,
        );
      }
    }
  },
);

it.each(["near", "mid", "far"])(
  "exposes the actual recess below a lifted %s footstool cushion",
  async (lod) => {
    const model = await build("footstool", { lod });
    const binding = controls(model),
      control = binding.controls[0];
    if (!control) throw Error("Missing cushion");
    expect(control.outputs.every(({ part }) => !part.startsWith("rail."))).toBe(true);
    const state = createMechanismState(binding);
    expect(ray(model, state.poses(0), 0.013, 0.017)).toBe("seat.cushion");
    state.setTarget(control, 1, 0);
    expect(ray(model, state.poses(control.durationTicks), 0.013, 0.017)).toBe("rail.apron");
  },
);

/** Read an owner from its actual indexed triangles; calculating a centre
 * from the emitted samples catches missing or wrongly grouped geometry. */
function member(model: GalleryModel, poses: readonly MechanismPose[], id: string) {
  const range = trace(model).find(({ part }) => part === id);
  if (!range) throw Error("Missing material range: " + id);
  const { draw, firstIndex, indexCount } = range;
  const pose = poses.find(({ part }) => part === id);
  const vertices = Array.from({ length: indexCount }, (_, i) => {
    const at = 3 * (draw.indices[firstIndex + i] ?? NaN);
    const p = draw.positions;
    return point([p[at] ?? NaN, p[at + 1] ?? NaN, p[at + 2] ?? NaN], pose);
  });
  const interval = (axis: 0 | 1 | 2) => {
    const samples = vertices.map((v) => v[axis]);
    const lo = Math.min(...samples),
      hi = Math.max(...samples);
    return { lo, hi, centre: (lo + hi) / 2 };
  };
  return { x: interval(0), y: interval(1), z: interval(2) };
}

it.each(["near", "mid", "far"])(
  "swivels the entire chair on a stationary radial base at %s",
  async (lod) => {
    const model = await build("task-chair", { lod });
    const binding = controls(model),
      control = binding.controls[0];
    if (!control) throw Error("Missing swivel");
    const state = createMechanismState(binding);
    const outputs = new Set(control.outputs.map((o) => o.part));
    expect(outputs.has("arm.rest.left")).toBe(true);
    expect(outputs.has("plate.mount")).toBe(true);
    expect(control.outputs.every((o) => !/^(wheel|piston|fork|spoke)\./u.test(o.part))).toBe(true);
    expect(ray(model, state.poses(0), 0, -0.26)).toBe("headrest.pad");
    for (const target of [1, 0]) {
      state.setTarget(control, target, target === 1 ? 0 : 90);
      const poses = state.poses(target === 1 ? 90 : 180);
      expect(ray(model, poses, target === 1 ? -0.26 : 0.26, 0)).toBe("headrest.pad");
      expect(ray(model, poses, 0, -0.26)).not.toBe("headrest.pad");
    }
    const sparse = controls(await build("task-chair", { lod, head: 0, arms: 0 }));
    expect(sparse.controls[0]?.outputs.some((o) => /^(arm|headrest)\./u.test(o.part))).toBe(false);
  },
);

it.each(["near", "mid", "far"])(
  "parks the trolley grip outside every tray through the %s arc",
  async (lod) => {
    for (const edits of [
      { width: 0.55, height: 0.58, grip: 0.07, tube: 0.024 },
      { width: 1.11, height: 0.58, grip: 0.28, tube: 0.01 },
    ]) {
      const model = await build("serving-trolley", { lod, ...edits, tiers: 4 });
      const binding = controls(model),
        control = binding.controls[0];
      if (!control) throw Error("Missing folding grip");
      expect(control.outputs.map((o) => o.part)).toEqual([
        "handle.left",
        "handle.right",
        "grip.bar",
      ]);
      const state = createMechanismState(binding);
      state.setTarget(control, 1, 0);
      for (let tick = 0; tick <= control.durationTicks; tick++) {
        const poses = state.poses(tick);
        const grip = member(model, poses, "grip.bar");
        expect(grip.x.hi).toBeLessThan(-edits.width / 2);
        expect(grip.y.lo).toBeGreaterThan(0.14);
        if (tick === control.durationTicks) {
          expect(grip.x.centre).toBeCloseTo(-edits.width / 2 - 2 * edits.tube, 6);
          expect(grip.y.centre).toBeLessThan(edits.height);
        }
      }
    }
  },
);

it.each(["near", "mid", "far"])(
  "unfolds only a chosen screen end into its neighbour plane at %s",
  async (lod) => {
    for (const panels of [2, 3, 6, 7]) {
      const angle = panels === 2 ? 58 : 23;
      const width = 2.14;
      const model = await build("room-divider", { panels, angle, width, depth: 0.08, lod });
      const binding = controls(model);
      expect(binding.controls.length).toBe(panels === 2 ? 1 : 2);
      for (const control of binding.controls) {
        const index = Number(control.path?.[1]);
        const neighbour = index === 0 ? 1 : index - 1;
        const owned = "screen." + String(index);
        const state = createMechanismState(binding);
        const anchor = member(model, state.poses(0), "screen." + String(neighbour));
        expect(control.outputs.some((o) => o.part === owned)).toBe(true);
        expect(control.outputs.every((o) => !o.part.startsWith("hinge."))).toBe(true);
        state.setTarget(control, 0, 0);
        const poses = state.poses(control.durationTicks);
        const folded = member(model, poses, owned);
        // The unfolded centres should be exactly one leaf apart measured
        // along the fixed neighbour, including the offset of the hinge axis.
        const yaw = ((neighbour % 2 === 0 ? 1 : -1) * angle * Math.PI) / 180;
        const step = ((index === 0 ? -1 : 1) * width) / panels;
        expect(folded.x.centre - anchor.x.centre).toBeCloseTo(Math.cos(yaw) * step, 6);
        expect(folded.z.centre - anchor.z.centre).toBeCloseTo(-Math.sin(yaw) * step, 6);
        expect(folded.y.lo).toBeCloseTo(anchor.y.lo, 6);
        for (const sibling of binding.controls)
          if (sibling !== control)
            expect(state.read(sibling, control.durationTicks).current).toBe(sibling.initial);
      }
    }
  },
);

it.each(["near", "mid", "far"])(
  "retains all tambour slats through both returns and moves the shelf independently at %s",
  async (lod) => {
    // The control never respawns a strip as it crosses the front lintel.
    // Compare actual, independently authored triangles, including both
    // surfaces of the pull and the fixed frame at several slider positions.
    const base = { lod, bars: 19, closure: 0.64, pullout: 0.21, radius: 0.72 };
    const before = await build("rolltop", base);
    const manifest = controls(before);
    const shutter = manifest.controls.find((c) => c.id === "close");
    const shelf = manifest.controls.find((c) => c.id === "extend");
    if (!shutter || !shelf) throw Error("Missing sliding joinery");
    const owners = new Set(shutter.outputs.map((o) => o.part));
    expect(owners.size).toBe(base.bars + 1);
    expect(owners.has("handle.pull")).toBe(true);
    // A large radius can put both curve centres behind z=0; the
    // important distinction is two different, non-coincident axes.
    const centres = new Set(
      shutter.outputs.filter((o) => o.kind === "hinge").map((o) => o.pivot[2]),
    );
    expect(centres.size).toBe(2);
    expect(Math.max(...centres) - Math.min(...centres)).toBeGreaterThan(0.06);
    expect(shelf.outputs.map((o) => o.part)).toEqual(["shelf.writing"]);
    const state = createMechanismState(manifest);
    let tick = 0;
    const all = new Set(trace(before).map(({ part }) => part));
    for (const [closure, pullout] of [
      [1, 0.21],
      [0.18, 0.21],
      [0.18, 0.45],
      [0.58, 0],
      [0.64, 0.21],
    ] as const) {
      const after = await build("rolltop", { ...base, closure, pullout });
      for (const control of controls(after).controls)
        state.setTarget(control, control.initial, tick);
      tick += shutter.durationTicks;
      const posed = state.poses(tick);
      precisePose(before, after, posed, all);
      if (closure === 0.18) {
        const tail = member(before, posed, "shutter.0");
        // The first slat retracts behind the pigeonholes, through the
        // reserved slot; there is no hidden intersection with the desktop.
        expect(tail.z.hi).toBeLessThan(member(before, posed, "top.desk").z.lo);
        expect(tail.z.lo).toBeGreaterThan(member(before, posed, "back.panel").z.hi);
      }
      if (closure === 1) {
        expect(member(before, posed, "shutter.18").y.lo).toBeGreaterThan(
          member(before, posed, "shelf.writing").y.hi,
        );
      }
    }
  },
);

it.each([
  { depth: 0.53, height: 1.82, width: 0.88, bars: 10, radius: 0.28, deck: 0.49 },
  { depth: 1.07, height: 0.91, width: 1.77, bars: 28, radius: 0.9, deck: 0.67 },
])(
  "reverses the full shutter at an independently authored extreme ($bars slats)",
  async (dials) => {
    const before = await build("rolltop", { ...dials, closure: 1 });
    const after = await build("rolltop", { ...dials, closure: 0.18 });
    const binding = controls(before);
    const shutter = binding.controls.find((c) => c.id === "close");
    if (!shutter) throw Error("Missing shutter");
    const state = createMechanismState(binding);
    state.setTarget(shutter, 0, 0);
    precisePose(
      before,
      after,
      state.poses(shutter.durationTicks),
      new Set(trace(before).map((r) => r.part)),
    );
  },
);

it.each(["near", "mid", "far"])(
  "telescopes both %s end leaves before raising the retained centre kit",
  async (lod) => {
    const before = await build("leaf-table", { lod, extension: 0 });
    const after = await build("leaf-table", { lod, extension: 0.29 });
    const manifest = controls(before);
    const control = manifest.controls[0];
    if (!control) throw Error("Missing table actuator");
    expect(control.initial).toBe(0);
    const owners = new Set(control.outputs.map((o) => o.part));
    expect(owners.has("insert.0")).toBe(true);
    expect(owners.has("insert.1")).toBe(true);
    expect(owners.has("moulding.centre.left")).toBe(lod !== "far");
    expect([...owners].some((id) => /^(apron|leg|slide\.guide)\./u.test(id))).toBe(false);
    const state = createMechanismState(manifest);
    const all = new Set(trace(before).map(({ part }) => part));
    state.setTarget(control, 1, 0);
    const t = control.durationTicks;
    const closed = state.poses(0);
    const middle = state.poses(t / 2);
    const first = member(before, closed, "insert.0");
    expect(member(before, middle, "insert.0").y.hi).toBeCloseTo(first.y.hi, 6);
    expect(member(before, middle, "leaf.right").x.lo).toBeGreaterThan(0.1);
    const raised = state.poses(t);
    precisePose(before, after, raised, all);
    expect(member(before, raised, "insert.0").y.hi).toBeCloseTo(
      member(before, raised, "leaf.right").y.hi,
      6,
    );
    state.setTarget(control, 0, t);
    const lowering = state.poses(t + 12);
    expect(member(before, lowering, "leaf.left").x.hi).toBeCloseTo(
      member(before, raised, "leaf.left").x.hi,
      6,
    );
    expect(member(before, lowering, "insert.0").y.hi).toBeLessThan(
      member(before, raised, "insert.0").y.hi,
    );
    precisePose(before, before, state.poses(2 * t), all);
  },
);

it.each([0.01, 0.65])(
  "keeps four stored extension leaves clear of the descending edge mouldings at ratio %s",
  async (extension) => {
    const model = await build("leaf-table", {
      extension,
      leaves: 4,
      slab: 0.1,
      lip: 0.45,
      overhang: 0.2,
      width: 1.12,
      height: 0.53,
      depth: 1.29,
    });
    const manifest = controls(model);
    const control = manifest.controls[0];
    if (!control) throw Error("Missing leaf bank");
    expect(control.initial).toBe(1);
    const state = createMechanismState(manifest);
    state.setTarget(control, 0, 0);
    for (let tick = 0; tick <= control.durationTicks; tick += 2) {
      const current = state.poses(tick);
      const edge = member(model, current, "insert.3");
      const half = member(model, current, "leaf.right");
      const trim = member(model, current, "moulding.right.right");
      // No tick may put the insert inside an end slab or its lower trim.
      expect(edge.x.hi < half.x.lo || edge.y.hi < trim.y.lo).toBe(true);
    }
  },
);
