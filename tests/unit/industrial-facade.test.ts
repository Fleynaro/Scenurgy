import { expect, it } from "vitest";
import { Draft, type Shape, type V } from "@scenurgy/buildings-pack/houses/draft";
import { facade, facadeTypes } from "@scenurgy/buildings-pack/industrial/facade";
import { decodeIndustrial, type Industrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { halls, type Hall } from "@scenurgy/buildings-pack/industrial/plan";

/** @param edits - Sparse physical dimensions, use, style or damage.
 * @param level - Representation to inspect.
 * @param seed - Independent deterministic variation.
 * @returns Complete facade stock before material batching. */
function build(edits: Partial<Industrial>, level = 0, seed = 71) {
  const all = halls(decodeIndustrial(edits));
  const d = new Draft(level, seed);
  for (const h of all) {
    d.group(h.id, "Hall", [h.x, 0, h.z], "building");
    facade(d, h);
  }
  return { d, all };
}

/** @param s - Any box or convex panel in the returned draft.
 * @returns Axis-aligned half-extents of its world projection. Applying
 * pitch, then slope, then yaw independently of the mesh adapter also
 * tests pitched ramps and gates on both side orientations. */
function radius(s: Shape): V {
  const x = s.options.rotateX ?? 0,
    y = s.options.rotateY ?? 0,
    z = s.options.rotateZ ?? 0;
  const sx = Math.sin(x),
    cx = Math.cos(x),
    sy = Math.sin(y),
    cy = Math.cos(y),
    sz = Math.sin(z),
    cz = Math.cos(z);
  /** @param axis - World component.
   * @param a - Projection of local X.
   * @param b - Projection of local Y.
   * @param c - Projection of local Z.
   * @returns Half-width of an enclosing interval on that axis. */
  function extent(axis: 0 | 1 | 2, a: number, b: number, c: number) {
    if (s.points) return Math.max(...s.points.map((q) => Math.abs(q[axis] - s.center[axis])));
    return (Math.abs(a) * s.size[0] + Math.abs(b) * s.size[1] + Math.abs(c) * s.size[2]) / 2;
  }
  return [
    extent(0, cy * cz, sy * sx - cy * sz * cx, sy * cx + cy * sz * sx),
    extent(1, sz, cz * cx, -cz * sx),
    extent(2, -sy * cz, cy * sx + sy * sz * cx, cy * cx - sy * sz * sx),
  ];
}

/** @param d - Constructed stock.
 * @param center - Centre of an axis-aligned access throat.
 * @param half - Half-size of the reserved volume.
 * @returns First intersecting piece, including cosmetic obstructions.
 * Touching the boundary is allowed within ten nanometres, far below
 * the thinnest finish. No aperture planner data is used here. */
function obstruction(d: Draft, center: V, half: V) {
  return d.shapes.find((s) => {
    // The bounding box of a sloping plate includes air above the toe.
    // Test the walking-face normal first. Pitch about X gives direction
    // (0, cos(theta), sin(theta)) on the front loading elevation.
    if (s.options.rotateX && !s.options.rotateY && !s.options.rotateZ) {
      const cos = Math.cos(s.options.rotateX),
        sin = Math.sin(s.options.rotateX);
      const normal = (s.center[1] - center[1]) * cos + (s.center[2] - center[2]) * sin;
      const reach = Math.abs(cos) * half[1] + Math.abs(sin) * half[2] + s.size[1] / 2;
      if (Math.abs(normal) >= reach - 1e-8) return false;
    }
    const r = radius(s);
    return ([0, 1, 2] as const).every(
      (i) => Math.abs(s.center[i] - center[i]) < r[i] + half[i] - 1e-8,
    );
  });
}

/** @param d - Constructed hall or campus.
 * @param h - Geometry of one supported footprint.
 * @returns Nothing. Check actual +Z gate and both lateral landings in
 * site coordinates without consulting any wall-local chart. */
function passages(d: Draft, h: Hall) {
  const { p, x, z } = h;
  const depth = p.wallThickness / 2;
  const gate = obstruction(d, [x, 1.2, z + p.depth / 2 + depth], [0.75, 1.2, depth + 0.22]);
  if (gate) throw Error("Grade obstructed by " + gate.id);
  for (const side of [-1, 1]) {
    if (!(side < 0 ? h.left : h.right)) continue;
    const y = h.linkFloor * p.storeyHeight;
    const link = obstruction(
      d,
      [x + side * (p.width / 2 + depth), y + 1.3, z],
      [depth + 0.12, 1.3, 1.1],
    );
    if (link) throw Error("Link obstructed by " + link.id);
  }
}

it("keeps both links and the grade entry open in 100 curved and asymmetric installations", () => {
  const profiles = ["rect", "chamfer", "soft", "oval", "round"] as const;
  const windows = ["grid", "arched", "lancet", "porthole", "strip", "curtain", "auto"] as const;
  const types = new Set<string>(facadeTypes);
  for (let i = 0; i < 100; i++) {
    const { d, all } = build(
      {
        width: 16 + ((i * 7) % 33),
        depth: 18 + ((i * 11) % 53),
        profile: profiles[i % 5] ?? "rect",
        corner: (i % 7) / 6,
        facets: 1 + (i % 6),
        layout: i % 2 ? "court" : "ell",
        bodies: 2 + (i % 2),
        floors: 1 + (i % 4),
        storeyHeight: 4 + (i % 9),
        escape: true,
        linkLevel: 1 + (i % 3),
        windowSystem: windows[i % 7] ?? "auto",
        columnSize: 0.16 + 0.1 * (i % 6),
        enclosure: i % 17 === 0 ? "skeleton" : i % 11 === 0 ? "open" : "closed",
        gates: i % 6,
        gateWidth: 2.4 + (i % 5) * 3.4,
        gateHeight: 2.6 + 1.48 * (i % 6),
        docks: i % 4,
        gateSystem: i % 3 === 0 ? "sectional" : i % 3 === 1 ? "roller" : "folding",
        glazing: (i % 9) / 8,
        bracing: (i % 5) / 4,
        abandonment: i / 100,
        wallThickness: 0.18 + 0.07 * (i % 5),
      },
      i % 3,
      187 * i,
    );
    for (const h of all) passages(d, h);
    const names = new Set([...d.groups.keys(), ...d.shapes.map((s) => s.id)]);
    for (const s of d.shapes) {
      if (!types.has(s.type) || !s.options.parent || !names.has(s.options.parent))
        throw Error("Unknown industrial surface " + s.id);
      if (s.type !== "WindowPane") continue;
      // Inverse-project centre separations onto the physical glass tangent.
      // Even an oblique facet must not conceal an opaque wall behind a light.
      const wall = d.groups.get(s.options.parent)?.parent;
      const yaw = s.options.rotateY ?? 0;
      const fill = d.shapes.find((other) => {
        if (!other.options.solid || other.options.parent !== wall || other.options.rotateZ)
          return false;
        const dx = s.center[0] - other.center[0],
          dz = s.center[2] - other.center[2];
        return (
          Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) <
            (s.size[0] + other.size[0]) / 2 - 1e-7 &&
          Math.abs(s.center[1] - other.center[1]) < (s.size[1] + other.size[1]) / 2 - 1e-7
        );
      });
      if (fill) throw Error("Covered glass " + s.id + " behind " + fill.id);
    }
  }
});

it("fits a full truck, shuts auxiliary gates and lands both sloping dock faces at exact levels", () => {
  for (const gateSystem of ["roller", "sectional", "folding"] as const) {
    const p = {
      width: 38,
      depth: 22,
      gates: 4,
      docks: 2,
      gateWidth: 4.8,
      gateHeight: 4.8,
      gateSystem,
      dockHeight: 1.17,
      openGates: 0,
    };
    const { d } = build(p);
    expect(obstruction(d, [0, 2.4, 11.35], [2.4, 2.4, 0.76])).toBeUndefined();
    const deployed = build({ ...p, openGates: 1 }).d;
    // Site the rail starts outside the parked stack. A clear centreline
    // alone would miss a rail running through the folded leaf.
    if (gateSystem === "folding") {
      const leaves = deployed.shapes.filter((s) => s.type === "DoorLeaf");
      const rails = deployed.shapes.filter((s) => s.type === "Handrail" || s.type === "Baluster");
      for (const leaf of leaves)
        for (const rail of rails) {
          const r = radius(rail);
          if (Math.abs(leaf.center[0] - rail.center[0]) < leaf.size[0] / 2 + r[0])
            expect(rail.center[2] - r[2]).toBeGreaterThan(leaf.center[2] + leaf.size[2] / 2);
        }
    }
    const ramps = d.shapes.filter((s) => s.type === "DockRamp" && s.options.solid);
    expect(ramps).toHaveLength(2);
    for (const r of ramps) {
      const a = r.options.rotateX ?? 0;
      const deck = d.shapes.find((s) => s.options.parent === r.options.parent && s.type === "Deck");
      if (!deck) throw Error("Ramp has no apron");
      for (const sign of [-1, 1]) {
        const y = r.center[1] + (r.size[1] * Math.cos(a) - sign * r.size[2] * Math.sin(a)) / 2;
        const z = r.center[2] + (r.size[1] * Math.sin(a) + sign * r.size[2] * Math.cos(a)) / 2;
        expect(y).toBeCloseTo(sign < 0 ? 0 : p.dockHeight, 8);
        expect(z).toBeCloseTo(sign < 0 ? 11 + 0.28 : deck.center[2] - deck.size[2] / 2, 8);
      }
      expect(deck.center[1] + deck.size[1] / 2).toBeCloseTo(p.dockHeight, 8);
      // Probe above the ramp toe. This same volume must detect a closed
      // secondary leaf, then clear once both secondary doors are opened.
      const center: V = [r.center[0], 1.6, 11.18];
      expect(obstruction(d, center, [0.6, 1.1, 0.17])?.type).toBe("DoorLeaf");
      expect(obstruction(deployed, center, [0.6, 1.1, 0.17])).toBeUndefined();
    }
  }
});

it("places the physical frame and broken lights independently of residency", () => {
  const p: Partial<Industrial> = {
    width: 23,
    depth: 28,
    floors: 2,
    gothic: 0.8,
    victorian: 0.75,
    medieval: 0.3,
    cladding: "brick",
    brokenGlass: 0.27,
    abandonment: 0.4,
    gates: 0,
  };
  const { d } = build(p);
  const ids = new Set(d.shapes.map((s) => [s.id, s.type, s.finish, s.options.parent].join("/")));
  const solids = d.shapes.filter((s) => s.options.solid);
  expect(d.shapes.some((s) => s.type === "Tracery")).toBe(true);
  expect(d.shapes.some((s) => s.type === "DoorHandle")).toBe(true);
  expect(build(p).d.shapes).toEqual(d.shapes);
  expect(build(p, 0, 992).d.shapes).not.toEqual(d.shapes);
  let last = Infinity;
  for (const level of [0, 1, 2]) {
    const stock = build(p, level).d.shapes;
    expect(stock.filter((s) => s.options.solid)).toEqual(solids);
    expect(stock.every((s) => ids.has([s.id, s.type, s.finish, s.options.parent].join("/")))).toBe(
      true,
    );
    const triangles = stock.reduce((sum, s) => sum + (s.points ? s.points.length - 2 : 12), 0);
    expect(triangles).toBeLessThan(last);
    last = triangles;
  }
  const frame = build({ enclosure: "skeleton", bracing: 1 }).d;
  expect(frame.shapes.some((s) => s.type === "CrossBrace" && s.options.solid)).toBe(true);
  expect(
    frame.shapes.some((s) => ["WindowPane", "WallPier", "DoorLeaf", "Spandrel"].includes(s.type)),
  ).toBe(false);
  for (const edit of [{ brokenGlass: 1 }, { panelLoss: 1 }, { glazing: 0 }])
    expect(build(edit).d.shapes.some((s) => s.type === "WindowPane")).toBe(false);
});

it("gives each architectural weight an independent geometry contribution on fixed materials", () => {
  const styles = [
    "medieval",
    "vernacular",
    "gothic",
    "victorian",
    "steampunk",
    "artDeco",
    "constructivist",
    "soviet",
    "bauhaus",
    "streamline",
    "brutalist",
    "modern",
    "highTech",
    "sustainable",
    "scifi",
    "cyberpunk",
  ];
  const controls: Partial<Industrial> = {
    cladding: "concrete",
    width: 20,
    depth: 19,
    glazing: 0.6,
  };
  const profile = (d: Draft) => d.shapes.map((s) => [s.center, s.size, s.points]);
  const reference = profile(build(controls).d);
  for (const style of styles)
    expect(profile(build({ ...controls, [style]: 0.81 }).d), style).not.toEqual(reference);
  expect(() => decodeIndustrial({ gateWidth: 0 })).toThrow();
  expect(() => decodeIndustrial({ enclosure: "ghost" })).toThrow();
});
