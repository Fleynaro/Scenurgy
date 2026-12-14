import { describe, expect, it } from "vitest";
import { createGalleryDamageSession, type GalleryDamageSession } from "@scenurgy/asset-runtime";
import type { GalleryMesh, FractureComponent, GalleryModel } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { bodyBalance } from "../../apps/client/gallery/range/balance";

/** One large slat: no vertex near its middle. A centroid-only cutter or
 * pre-computed shards would either miss this contact or erase the corner. */
function sheet(part: string, z = 0, x = 0, size = 5): GalleryMesh {
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  return {
    part,
    material: "tile",
    color: [0.5, 0.4, 0.3],
    positions: new Float32Array([
      x - size,
      -size,
      z,
      x + size,
      -size,
      z,
      x + size,
      size,
      z,
      x - size,
      size,
      z,
    ]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    flow: uv.slice(),
    colors: new Float32Array(16).fill(0.5),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    surfaceMap: { width: 1, height: 1, uv, rgba: new Uint8Array([18, 25, 30, 255]) },
  };
}
function profile(part: string, opts: Partial<FractureComponent> = {}): FractureComponent {
  return { part, toughness: 0.65, roughness: 0.5, thickness: 0.1, ...opts };
}
function build(
  meshes: GalleryMesh[],
  components = meshes.map((m) => profile(m.part)),
  scale = 10,
): GalleryModel {
  return { meshes, fracture: { scale, components } };
}
function required<T>(v: T | undefined): T {
  if (v === undefined) throw new Error("Expected measured value");
  return v;
}
function above(state: GalleryDamageSession, x = 0, y = 0) {
  return required(state.pick([x, y, 4], [0, 0, -1]));
}
/** Independent projected triangle-area witness in the XY plane. */
function projected(mesh: GalleryMesh) {
  const xy = (i: number, axis: number) =>
    required(mesh.positions[3 * required(mesh.indices[i]) + axis]);
  let twiceArea = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const area =
      (xy(i + 1, 0) - xy(i, 0)) * (xy(i + 2, 1) - xy(i, 1)) -
      (xy(i + 2, 0) - xy(i, 0)) * (xy(i + 1, 1) - xy(i, 1));
    expect(area).toBeGreaterThanOrEqual(-1e-5);
    twiceArea += area;
  }
  return twiceArea / 2;
}

describe("Gallery fracture • local surface transactions", () => {
  it("takes true two-sided, finite segment contacts and ignores a camera-relative sky", () => {
    const m = build([sheet("back", -2), sheet("front")]);
    const state = createGalleryDamageSession({
      ...m,
      meshes: [...m.meshes, { ...sheet("sky", 2), background: true }],
    });
    expect(state.pick([0, 0, 4], [0, 0, -2], 3.99)).toBeUndefined();
    expect(state.pick([0, 0, 4], [0, 0, -2], 4)).toMatchObject({ part: "front", distance: 4 });
    expect(state.pick([0, 0, -1], [0, 0, 1])?.normal[2]).toBe(-1);
    expect(state.pick([6, 0, 3], [0, 0, -1])).toBeUndefined();
    expect(state.pick([0, 0, 0], [1, 0, 0])).toBeUndefined();
    expect(() => state.pick([0, 0, 4], [0, 0, 0])).toThrow();
  });
  it("perforates a wide face, not its entire material batch; repeats through the gap", () => {
    const front = sheet("screen"),
      rear = sheet("backing", -2);
    const model = build([front, rear]),
      a = createGalleryDamageSession(model),
      b = createGalleryDamageSession(model);
    const hit = above(a, 2, -1);
    expect(a.meshes[0]).toBe(front);
    const result = a.impact(hit, 1);
    expect(result.changed.map((c) => c.index)).toEqual([0, 2]);
    expect(result.removed).toEqual(1);
    expect(a.meshes[1]).toBe(rear);
    expect(result.debris.length).toBeGreaterThan(1);
    expect(result.debris.length).toBeLessThanOrEqual(20);
    const wall = required(a.meshes[0]);
    expect(projected(wall)).toBeLessThan(99.9);
    expect(projected(wall)).toBeGreaterThan(98);
    expect(projected(front)).toBe(100);
    expect(above(a, 2, -1).part).toBe("backing");
    expect(above(b, 2, -1).part).toBe("screen");
    a.impact(above(a, 2, -1), 1);
    expect(a.pick([2, -1, 3], [0, 0, -1])).toBeUndefined();
    a.impact(above(a, -3, 1), 1);
    expect(a.pick([2, -1, 3], [0, 0, -1])).toBeUndefined();
    expect(above(a, -3, 1).part).toBe("backing");
    expect(above(a, 0, 0).part).toBe("screen");
    expect(a.meshes.length).toBe(3);
  });
  it("reconstructs all interpolated channels, while keeping atlas bytes and part bindings", () => {
    const panel = sheet("panel");
    const state = createGalleryDamageSession(build([panel]));
    state.impact(above(state), 1);
    const m = required(state.meshes[0]),
      uv = required(m.surfaceMap).uv;
    expect(m.surfaceMap?.rgba).toBe(panel.surfaceMap?.rgba);
    expect(m.surfaces).toMatchObject([
      { part: "panel", firstIndex: 0, indexCount: m.indices.length },
    ]);
    expect(m.flow).toEqual(uv);
    expect(m.colors?.length).toBe((4 * m.positions.length) / 3);
    for (let i = 0; i < uv.length; i += 2) {
      expect(uv[i]).toBeCloseTo(0.5 + required(m.positions[i * 1.5]) / 10, 5);
      expect(uv[i + 1]).toBeCloseTo(0.5 + required(m.positions[i * 1.5 + 1]) / 10, 5);
      expect(m.normals?.[i * 1.5 + 2]).toBe(1);
    }
    expect(state.meshes[1]?.emission).toBeUndefined();
  });
  it("leaves a re-pickable recess on tough stock and immediately opens weak stock", () => {
    const sturdy = createGalleryDamageSession(
      build([sheet("A")], [profile("A", { toughness: 1 })]),
    );
    const thin = createGalleryDamageSession(build([sheet("A")], [profile("A", { toughness: 0 })]));
    sturdy.impact(above(sturdy), 0.3);
    thin.impact(above(thin), 0.3);
    expect(thin.pick([0, 0, 3], [0, 0, -1])).toBeUndefined();
    const dent = above(sturdy);
    expect(dent.point[2]).toBeLessThan(0);
    expect(dent.mesh).toBe(1);
    sturdy.impact(dent, 0.3);
    expect(sturdy.pick([0, 0, 2], [0, 0, -1])).toBeUndefined();
  });
  it.each([true, false])(
    "discards a swallowed panel’s unsupported floor, not its namesake’s intact recess (root: %s)",
    (root) => {
      const state = createGalleryDamageSession(
        build(
          [sheet("plate", 0, 0, 0.08), sheet("plate", 0, 2, 0.9)],
          [profile("plate", { toughness: 1, ...(root ? { structure: "root" } : {}) })],
        ),
      );
      state.impact(above(state, 2), 0.55);
      const retained = above(state, 2);
      expect(retained.mesh).toBe(2);
      expect(retained.point[2]).toBeLessThan(0);
      // Both recesses share the same owner and draw. Only the small one
      // loses its entire perimeter; it must not leave a pickable wafer.
      state.impact(above(state), 0.55);
      expect(state.pick([0, 0, 4], [0, 0, -1])).toBeUndefined();
      expect(above(state, 2).point).toEqual(retained.point);
      expect(above(state, 2).mesh).toBe(2);
    },
  );
  it("keeps disjoint exact owners in the same draw with independent responses", () => {
    const slot = parseLocalId("outer", "/test");
    const state = createGalleryDamageSession(
      build(
        [
          {
            ...sheet("batch"),
            surfaces: [
              { part: "A", slot, firstIndex: 0, indexCount: 3 },
              { part: "B", slot, firstIndex: 3, indexCount: 3 },
            ],
          },
        ],
        [profile("A", { toughness: 1 }), profile("B", { toughness: 0 })],
      ),
    );
    expect(above(state, 1, -2).part).toBe("A");
    expect(above(state, -2, 1).part).toBe("B");
    state.impact(above(state, -2, 1), 0.25);
    expect(state.pick([-2, 1, 3], [0, 0, -1])).toBeUndefined();
    state.impact(above(state, 1, -2), 0.25);
    expect(above(state, 1, -2).part).toBe("A");
    expect(above(state, -3, 3).part).toBe("B");
  });
  it("propagates only after the last support detaches, then releases a dependent chain", () => {
    const ids = ["clipA", "clipB", "frame", "label", "adjacent"];
    const components = [
      profile("clipA", { breakaway: true }),
      profile("clipB", { breakaway: true }),
      profile("frame", { supports: ["clipA", "clipB"] }),
      profile("label", { supports: ["frame"] }),
      profile("adjacent"),
    ];
    const sheets = ids.map((id, i) => sheet(id, 0, i * 2, 0.2));
    const s = createGalleryDamageSession(build(sheets, components));
    s.impact(above(s, 0.19), 1);
    expect(s.meshes[0]?.indices.length).toBe(0);
    expect(s.meshes[2]).toBe(sheets[2]);
    const second = s.impact(above(s, 2), 1);
    expect(second.changed.map((c) => c.index)).toEqual([1, 2, 3]);
    expect(s.pick([6, 0, 2], [0, 0, -1])).toBeUndefined();
    expect(s.meshes[4]).toBe(sheets[4]);
  });
  it("bounds shards on dense draws and repeats deterministic edits across independent instances", () => {
    const meshes = Array.from({ length: 60 }, (_, i) => sheet("wall" + String(i), -i / 500));
    const model = build(meshes),
      a = createGalleryDamageSession(model),
      b = createGalleryDamageSession(structuredClone(model));
    const result = a.impact(above(a), 1);
    expect(result.debris.length).toBe(20);
    expect(result.debris).toEqual(b.impact(above(b), 1).debris);
    expect(a.meshes).toEqual(b.meshes);
    expect(
      result.debris.every(
        (d) => d.lifetime > 0 && d.velocity.every(Number.isFinite) && d.mesh.indices.length === 24,
      ),
    ).toBe(true);
  });
  it("preserves local holes across renamed and rescaled contacts including shared diagonals", () => {
    for (let i = 0; i < 120; i++) {
      const size = 0.1 * 2 ** (i % 13),
        x = size * ((i % 4) - 2),
        part = "p" + String(i);
      const state = createGalleryDamageSession(
        build([sheet(part, 0, x, size)], [profile(part, { thickness: size / 40 })], 2 * size),
      );
      const dx = i % 2 === 0 ? 0 : Math.cos(i) * size * 0.55;
      const hit = above(state, x + dx, 0);
      state.impact(hit, 1, 0.25 + (i % 8) / 4);
      expect(state.pick([x + dx, 0, 4], [0, 0, -1])).toBeUndefined();
      expect(above(state, x + 0.7 * size, -0.8 * size).part).toBe(part);
    }
  });
  it("rejects stale contacts, invalid controls and zero-cost no-ops without mutation", () => {
    const s = createGalleryDamageSession(build([sheet("tile")]));
    const hit = above(s),
      old = s.meshes;
    expect(s.impact(hit, 0)).toEqual({ debris: [], changed: [], radius: 0, removed: 0 });
    expect(() => s.impact(hit, Number.NaN)).toThrow();
    expect(() => s.impact(hit, 1, 3)).toThrow();
    expect(s.meshes).toBe(old);
    s.impact(hit, 1);
    const changed = s.meshes;
    expect(() => s.impact(hit, 1)).toThrow();
    expect(s.meshes).toBe(changed);
  });
  it("refuses invalid coverage, ambiguous owners, unsupported geometry and unbounded inputs", () => {
    const panel = sheet("P"),
      p = profile("P");
    for (const model of [
      { meshes: [panel] },
      build([panel], [p, p]),
      build([panel], [p, profile("unbound")]),
      build([panel], [{ ...p, supports: ["P"] }]),
      build([panel], [{ ...p, supports: ["?"] }]),
      build([panel], [{ ...p, toughness: 2 }]),
      build([panel], [p], Infinity),
      build([{ ...panel, surfaces: [] }]),
      build([{ ...panel, indices: new Uint16Array([0, 1, 9]) }]),
      build([{ ...panel, indices: new Uint32Array(900003) }]),
      build([{ ...panel, colors: new Float32Array(1) }]),
    ])
      expect(() => createGalleryDamageSession(model)).toThrow();
  });
  it("retains a hundred separated edits in a single revision chain, with one extra draw", () => {
    const s = createGalleryDamageSession(build([sheet("stock")]));
    for (let i = 0; i < 100; i++) {
      const x = (i % 10) - 4.5,
        y = Math.floor(i / 10) - 4.5;
      s.impact(above(s, x, y), 0.9, 0.25);
    }
    for (let i = 0; i < 100; i++) {
      const x = (i % 10) - 4.5,
        y = Math.floor(i / 10) - 4.5;
      expect(s.pick([x, y, 3], [0, 0, -1])).toBeUndefined();
    }
    expect(s.meshes.length).toBe(2);
    expect(above(s, 0, 0).part).toBe("stock");
  });
  it("refuses excessive clipping before committing a partial revision", () => {
    const panel = sheet("stack"),
      indices = new Uint32Array(3 * 9000);
    for (let i = 0; i < indices.length; i += 3) indices.set([0, 1, 2], i);
    const s = createGalleryDamageSession(build([{ ...panel, indices }]));
    const old = s.meshes,
      contact = above(s, 1, -2);
    expect(() => s.impact(contact, 1)).toThrow(/budget/);
    expect(s.meshes).toBe(old);
    expect(above(s, 1, -2)).toEqual(contact);
  });
});

describe("Gallery fracture • protected backing and support", () => {
  it("closes a glancing inset at a natural panel edge without filling the doorway", () => {
    const state = createGalleryDamageSession(
      build([sheet("jamb", 0, 0, 1)], [profile("jamb", { thickness: 0.4, recessDepth: 0.12 })]),
    );
    const pick = (x: number) => state.pick([x - 1, 0, 1], [1, 0, -1]);
    const edge = required(pick(0.99));
    expect(pick(1.001)).toBeUndefined();
    expect(state.impact(edge, 1).removed).toBeGreaterThan(0);
    for (let x = 0.81; x < 1; x += 0.005) {
      const inset = required(pick(x));
      expect(inset.mesh).toBe(1);
      expect(inset.point[2]).toBeLessThan(0);
      expect(inset.point[2]).toBeGreaterThanOrEqual(-0.120001);
    }
    expect(pick(1.001)).toBeUndefined();
    expect(state.impact(required(pick(0.99)), 1).changed).toHaveLength(0);
  });

  it("recesses a single sheet in three orientations without opening the rear", () => {
    const permutations = [
      [0, 1, 2],
      [2, 0, 1],
      [1, 2, 0],
    ] as const;
    for (const axes of permutations) {
      const rotate = (point: readonly [number, number, number]) =>
        [point[axes[0]], point[axes[1]], point[axes[2]]] as const;
      const front = sheet("wall");
      const positions = Float32Array.from(
        Array.from({ length: front.positions.length / 3 }, (_, i) =>
          rotate([
            required(front.positions[3 * i]),
            required(front.positions[3 * i + 1]),
            required(front.positions[3 * i + 2]),
          ]),
        ).flat(),
      );
      const state = createGalleryDamageSession(
        build(
          [{ ...front, positions }],
          [
            profile("wall", {
              toughness: 0.2,
              thickness: 0.4,
              recessDepth: 0.12,
              coreKind: "masonry",
            }),
          ],
        ),
      );
      const pick = (x: number, y: number) =>
        required(state.pick(rotate([x, y, 4]), rotate([0, 0, -1])));
      const hit = pick(1, 0);
      expect(hit.distance).toBeCloseTo(4, 6);
      expect(state.impact(hit, 1).removed).toBeGreaterThan(0);
      const backing = pick(1, 0);
      expect(backing.mesh).toBe(1);
      expect(backing.distance).toBeCloseTo(4.12, 5);
      for (let i = 0; i < 12; i++) {
        expect(state.impact(pick(1, 0), 1).changed).toHaveLength(0);
        expect(state.deform(pick(1, 0), 1).reason).toBe("rigid");
      }
      // A nearby intact hit can grow the scar but must not remove its backing.
      expect(state.impact(pick(1.8, 0), 1).removed).toBeGreaterThan(0);
      for (const x of [1, 1.3, 1.6, 1.8]) expect(pick(x, 0).distance).toBeLessThanOrEqual(4.12001);
    }
  });

  it("retains the fixed support without whole-body recoil or cutting the backing next to glass", () => {
    const glass = { ...sheet("window", 0, 0, 1), opacity: 0.35 };
    const foundation = sheet("foundation", -0.05);
    const components = [
      profile("window", { toughness: 0.08, thickness: 0.015, coreKind: "glass" }),
      profile("foundation", { structure: "root", fixed: true }),
    ];
    const fracture = { scale: 10, body: "anchored", components } as const;
    const model = { fracture, meshes: [glass, foundation] };
    const state = createGalleryDamageSession(model);
    const hit = above(state);
    const response = state.impact(hit, 1);
    expect(response.changed.map(({ index }) => index)).not.toContain(1);
    expect(state.meshes[1]).toBe(foundation);
    expect(response.debris.length).toBeGreaterThan(0);
    expect(response.debris.every(({ mesh }) => mesh.opacity === 0.35)).toBe(true);
    expect(bodyBalance(fracture, model.meshes)(response, hit, 1)).toBeUndefined();
    const ground = above(state);
    expect(ground.part).toBe("foundation");
    expect(state.impact(ground, 1).changed).toHaveLength(0);
    expect(() => createGalleryDamageSession(build(model.meshes, components))).toThrow(/response/u);
  });
});

it("keeps wood and masonry in one bounded, stable material chart across edits", () => {
  const state = createGalleryDamageSession(
    build(
      [sheet("oak", 0, -2, 1.8), sheet("wall", 0, 2, 1.8)],
      [
        profile("oak", { coreKind: "wood", thickness: 0.4, recessDepth: 0.14 }),
        profile("wall", { coreKind: "masonry", thickness: 0.4, recessDepth: 0.14 }),
      ],
    ),
  );
  state.impact(above(state, -2), 1);
  state.impact(above(state, 2), 1);
  const shared = required(state.meshes[2]);
  expect(state.meshes).toHaveLength(3);
  expect(shared.detail?.kind).toBe("section");
  const charts = required(shared.flow);
  expect(charts.length).toBe((shared.positions.length / 3) * 4);
  for (const { part, firstIndex, indexCount } of required(shared.surfaces)) {
    expect(["oak", "wall"]).toContain(part);
    const materialCode = part === "oak" ? 1 : 2;
    for (let i = firstIndex; i < firstIndex + indexCount; i++) {
      const vertex = required(shared.indices[i]);
      expect(charts[4 * vertex + 3]).toBe(materialCode);
      for (let j = 0; j < 3; j++)
        expect(charts[4 * vertex + j]).toBeCloseTo(required(shared.positions[3 * vertex + j]));
    }
  }
});

it("will not bend protected stock through the back of a different flexible part", () => {
  const frame = sheet("frame", -0.06, 0, 1);
  const wall = sheet("wall", -0.06, -2.4, 0.5);
  const body = sheet("skin");
  const state = createGalleryDamageSession({
    fracture: {
      scale: 10,
      body: "anchored",
      components: [
        profile("skin", { dent: 1 }),
        profile("frame", { structure: "root", fixed: true }),
        profile("wall", { recessDepth: 0.04 }),
      ],
    },
    meshes: [body, frame, wall],
  });
  for (const x of [0, -2.4]) {
    expect(state.deform(above(state, x), 1)).toMatchObject({ reason: "rigid", changed: [] });
    expect(state.meshes).toEqual([body, frame, wall]);
  }
  expect(state.deform(above(state, 3), 1).changed.map(({ index }) => index)).toEqual([0]);
  expect(state.meshes[1]).toBe(frame);
  expect(state.meshes[2]).toBe(wall);
});

it("uses the authored wood pigment for atlas-free chips instead of its white base multiplier", () => {
  const oak = { ...sheet("timber"), color: [1, 1, 1] as const };
  const coreColor = [0.47, 0.29, 0.14] as const;
  const state = createGalleryDamageSession(
    build([oak], [profile("timber", { coreKind: "wood", coreColor })]),
  );
  const result = state.impact(above(state), 1);
  expect(result.debris.length).toBeGreaterThan(0);
  for (const { mesh } of result.debris) {
    expect(mesh.surfaceMap).toBeUndefined();
    expect(mesh.color).toEqual(coreColor);
  }
});

it.each([0.035, 0.8])("keeps a pane edge inside its gauge with no opaque cap at %f", (power) => {
  const thickness = 0.003;
  const pane = { ...sheet("pane"), opacity: 0.37 };
  const fracture = profile("pane", {
    coreKind: "glass",
    thickness,
    toughness: 0.12,
    roughness: 0.98,
  });
  const state = createGalleryDamageSession(build([pane], [fracture]));
  const result = state.impact(above(state), power, 1.4);
  expect(result.removed).toBeGreaterThan(0);
  expect(result.debris.length).toBeGreaterThan(0);
  expect(result.debris.every((d) => d.mesh.opacity === pane.opacity)).toBe(true);
  expect(state.pick([0, 0, 1], [0, 0, -1])).toBeUndefined();
  expect(state.pick([0, 0, -1], [0, 0, 1])).toBeUndefined();
  const section = required(state.meshes[1]);
  expect(section.indices.length).toBeLessThan(300);
  let tip = 0;
  let lo = 0;
  let hi = 0;
  for (const index of section.indices) {
    const x = required(section.positions[3 * index]);
    const y = required(section.positions[3 * index + 1]);
    const z = required(section.positions[3 * index + 2]);
    tip = Math.max(tip, Math.hypot(x, y));
    lo = Math.min(lo, z);
    hi = Math.max(hi, z);
  }
  expect(lo).toBeCloseTo(-thickness, 6);
  expect(hi).toBe(0);
  // Stress ticks sit on remaining glass. They neither enter the aperture
  // nor spread unbounded to the corners of a very large source triangle.
  expect(tip).toBeGreaterThan(result.radius * 1.12);
  expect(tip).toBeLessThan(result.radius * 2.6);
  const response = state.impact(above(state, result.radius * 1.2), 1);
  expect(response.removed).toBeGreaterThan(0);
  expect(state.pick([0, 0, 1], [0, 0, -1])).toBeUndefined();
});

// A remote woven screen: independently indexed triangles intentionally use
// one tiny tile. No enormous coordinate array or renderer needed to exercise
// the actual intake ceiling. A competing full screen at the edit site must
// still be refused before any local faces, including old lining, are changed.
function screen(part: string, faces: number, x = 90): GalleryMesh {
  const tile = sheet(part, 0, x, 1);
  const indices = new Uint16Array(faces * 3);
  for (let i = 0; i < indices.length; i += 3) {
    indices[i + 1] = 1;
    indices[i + 2] = 2;
  }
  return { ...tile, indices };
}
const windowRecipe = {
  scale: 10,
  body: "anchored",
  surfaceWindows: true,
  components: [
    profile("lintel", { recessDepth: 0.06, coreKind: "masonry" }),
    profile("background"),
    profile("pane", { coreKind: "glass", thickness: 0.01 }),
  ],
} as const;

it("edits both halves at a stock span boundary and preserves independent glazing, then resets", () => {
  // Exactly 300k triangles in the first span. The two adjoining, separately
  // textured halves of a continuous owner therefore sit in different spans.
  const left = sheet("lintel", 0, -2, 2),
    right = sheet("lintel", 0, 2, 2);
  const remote = screen("background", 299998);
  const pane = { ...sheet("pane", 0, 7, 1), opacity: 0.25 };
  const model = { meshes: [remote, left, right, pane], fracture: windowRecipe };
  const state = createGalleryDamageSession(model);
  const hit = above(state, -0.04);
  const delta = state.impact(hit, 1);
  expect(delta.changed.map((c) => c.index)).toEqual([1, 2, 4]);
  expect(state.meshes[0]).toBe(remote);
  expect(state.meshes[3]).toBe(pane);
  expect(state.meshes[1]?.surfaceMap?.rgba).toBe(left.surfaceMap?.rgba);
  expect(state.meshes[2]?.surfaceMap?.rgba).toBe(right.surfaceMap?.rgba);
  expect(() => state.impact(hit, 1)).toThrow(/outdated/u);
  const check = () => {
    for (const x of [-0.18, -0.05, 0, 0.05, 0.18])
      expect(above(state, x).distance).toBeCloseTo(4.06, 5);
  };
  check();
  const after = state.impact(above(state, 7), 1);
  expect(after.debris.length).toBeGreaterThan(0);
  expect(after.debris.every((d) => d.mesh.opacity === 0.25)).toBe(true);
  expect(state.pick([7, 0, 4], [0, 0, -1])).toBeUndefined();
  expect(state.meshes[0]).toBe(remote);
  check();
  const original = createGalleryDamageSession(model);
  expect(above(original, 0.05).distance).toBe(4);
  expect(above(original, 7).part).toBe("pane");
  for (const [i, mesh] of model.meshes.entries()) expect(original.meshes[i]).toBe(mesh);
});

it("refuses dense edits, unsupported graphs and a third span without publishing", () => {
  const crowded = screen("background", 300000, 0);
  const model = {
    meshes: [crowded, sheet("lintel", 0, 0, 2), sheet("pane", 0, 9, 1)],
    fracture: windowRecipe,
  };
  const session = createGalleryDamageSession(model);
  const stable = session.meshes,
    old = above(session, 9);
  expect(() => session.impact(above(session), 1)).toThrow(/Local damage window/u);
  expect(session.meshes).toBe(stable);
  expect(session.impact(old, 1).removed).toBeGreaterThan(0);
  const { components, scale } = windowRecipe;
  expect(() =>
    createGalleryDamageSession({ ...model, fracture: { components, scale, body: "anchored" } }),
  ).toThrow(/Mid or Far LOD/u);
  expect(() =>
    createGalleryDamageSession({ ...model, fracture: { components, scale, surfaceWindows: true } }),
  ).toThrow(/independent anchored/u);
  for (const overrides of [
    { supports: ["pane"] },
    { structure: "root" as const },
    { structure: "trim" as const },
  ]) {
    const mixed = [profile("lintel", overrides), ...components.slice(1)];
    expect(() =>
      createGalleryDamageSession({ ...model, fracture: { ...windowRecipe, components: mixed } }),
    ).toThrow(/independent anchored/u);
  }
  expect(() =>
    createGalleryDamageSession({ ...model, meshes: [...model.meshes, crowded] }),
  ).toThrow(/Surface display exceeds/u);
});

it("charges backing stores and refuses an oversized worker reply before publishing", () => {
  const remote = screen("background", 299998);
  const pane = sheet("pane", 0, 7, 1);
  // A tiny visible stream can retain a much larger source store. Admission
  // charges the full allocation even when a material only references one UV.
  const positions = new Float32Array(new ArrayBuffer(64 * 1024 * 1024), 0, 12);
  positions.set(pane.positions);
  expect(() =>
    createGalleryDamageSession({
      meshes: [remote, sheet("lintel"), { ...pane, positions }],
      fracture: windowRecipe,
    }),
  ).toThrow(/display storage budget/u);

  // One tiny local face is editable, but the rest of its draw contains
  // enough independent range metadata to exceed the per-message allowance.
  // Distinct slots stop a compactor merging neighboring semantic ranges.
  const part = "tile".repeat(120);
  const plate = screen(part, 16000, 0);
  const a = parseLocalId("dark", "/test"),
    b = parseLocalId("light", "/test");
  const surfaces = Array.from({ length: 16000 }, (_, i) => {
    if (i) plate.indices.set([0, 2, 3], 3 * i);
    return { part, slot: i % 2 ? a : b, firstIndex: i * 3, indexCount: 3 };
  });
  const session = createGalleryDamageSession({
    meshes: [remote, { ...plate, surfaces }, pane],
    fracture: {
      ...windowRecipe,
      components: [profile(part, { recessDepth: 0.05 }), ...windowRecipe.components.slice(1)],
    },
  });
  const stable = session.meshes,
    prior = above(session, 7);
  expect(() => session.impact(above(session, 0.65, -0.65), 1)).toThrow(/reply storage budget/u);
  expect(session.meshes).toBe(stable);
  expect(session.impact(prior, 1).removed).toBeGreaterThan(0);
});

it.each([1, -1])(
  "keeps an independent full-panel backing from side %i, never a door plug",
  (side) => {
    const wall = sheet("wall", 0, 0, 0.055);
    // A second panel shares the same occurrence but not the doorway between
    // them. The scar must not bulge over the edge into the opening.
    const jamb = sheet("wall", 0, 0.24, 0.05);
    const glass = { ...sheet("pane", 0, 0.7, 0.09), opacity: 0.24 };
    const model = {
      meshes: [wall, jamb, glass],
      fracture: {
        scale: 10,
        body: "anchored",
        components: [
          profile("wall", { coreKind: "masonry", thickness: 0.16, recessDepth: 0.08 }),
          profile("pane", { coreKind: "glass", breakaway: true, thickness: 0.01 }),
        ],
      },
    } as const;
    const state = createGalleryDamageSession(model);
    const pick = (x: number, sign = side) => state.pick([x, 0, sign], [0, 0, -sign]);
    expect(state.impact(required(pick(0)), 1, 2).removed).toBe(4);
    expect(state.meshes[0]?.indices.length).toBe(0);
    expect(state.meshes[1]?.indices.length).toBe(0);
    expect(state.meshes[2]).toBe(glass);
    const check = () => {
      for (const x of [-0.053, 0, 0.053, 0.191, 0.24, 0.289]) {
        for (const sign of [1, -1]) {
          const back = required(pick(x, sign));
          expect(back.mesh).toBe(3);
          expect(back.part).toBe("wall");
          expect(back.point[2]).toBeCloseTo(-0.08 * side, 5);
          expect(state.impact(back, 1, 2).changed).toHaveLength(0);
        }
      }
      for (const x of [-0.056, 0.056, 0.12, 0.189, 0.291]) expect(pick(x)).toBeUndefined();
      const section = required(state.meshes[3]);
      expect(section.opacity ?? 1).toBe(1);
      expect(section.frontFacesOnly).not.toBe(true);
      expect(required(section.colors).every((v, i) => i % 4 !== 3 || v === 1)).toBe(true);
    };
    check();
    const burst = state.impact(required(pick(0.7)), 1, 2);
    expect(burst.debris.length).toBeGreaterThan(0);
    expect(burst.debris.every((d) => d.mesh.opacity === glass.opacity)).toBe(true);
    expect(pick(0.7)).toBeUndefined();
    check();
  },
);

it("does not promote mobile or structural stock to permanent anchored backing", () => {
  const panel = sheet("plate", 0, 0, 0.06);
  const finish = profile("plate", { thickness: 0.16, recessDepth: 0.08 });
  const structure = sheet("pier", 0, 2, 0.2);
  const mobile = build([panel], [finish]);
  const assembly = {
    meshes: [panel, structure],
    fracture: {
      scale: 10,
      body: "anchored",
      components: [{ ...finish, structure: "trim" }, profile("pier", { structure: "root" })],
    },
  } as const;
  for (const model of [mobile, assembly]) {
    const state = createGalleryDamageSession(model);
    expect(state.impact(above(state), 1, 2).removed).toBeGreaterThan(0);
    expect(state.pick([0, 0, 1], [0, 0, -1])).toBeUndefined();
  }
});
