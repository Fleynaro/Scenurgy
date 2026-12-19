import type { Draft, V } from "../houses/draft";
import type { Refinery, refineryPlan } from "./parameters";

type Site = ReturnType<typeof refineryPlan>;

/** @param d - Draft. @param p - Perimeter appearance. @param id - Run owner.
 * @param from - Left end at grade. @param to - Right end at grade.
 * Long pale concrete panels and a steel paling with narrow vertical bars
 * have different silhouettes. At distance retain closed-panel mass or
 * the palisade rails and lose repeated pickets first. */
function fence(d: Draft, p: Refinery, id: string, from: V, to: V) {
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]),
    h = p.fenceHeight;
  const at = (t: number, y: number): V => [
    from[0] + (to[0] - from[0]) * t,
    y,
    from[2] + (to[2] - from[2]) * t,
  ];
  const opts = { parent: id };
  d.group(id, "BundWall", at(0.5, 0), "building");
  const closed = p.fence === "concrete";
  d.beam(
    id + ".wall",
    "BundWall",
    "stone",
    at(0, closed ? h * 0.5 : 0.19),
    at(1, closed ? h * 0.5 : 0.19),
    closed ? h : 0.38,
    0.21,
    opts,
  );
  d.beam(id + ".rail", "Handrail", "panel", at(0, h * 0.84), at(1, h * 0.84), 0.11, 0.26, opts);
  const posts = Math.ceil(length / 5.8);
  for (let j = 0; j <= posts; j++) {
    if (d.level === 2 && j !== posts && j % 3) continue;
    const key = id + ".pier" + String(j);
    d.box(key, "Pier", closed ? "floor" : "panel", at(j / posts, h * 0.5), [0.22, h, 0.22], opts);
    if (!closed && !d.level && j < posts) {
      const n = Math.ceil(length / posts / 0.65);
      for (let i = 1; i < n; i++)
        d.box(
          key + ".bar" + String(i),
          "VerticalStud",
          "rail",
          at((j + i / n) / posts, h * 0.5),
          [0.065, h * 0.91, 0.068],
          opts,
        );
    }
  }
}

/** @param d - Site survey. @param p - Gate opening and boundary type.
 * Both leaves are built in their parked positions behind the piers.
 * One live slider closes them symmetrically. The access street therefore
 * remains unobstructed at spawn, regardless of the boundary material. */
function gate(d: Draft, p: Refinery) {
  if (p.fence === "none") return;
  const z = p.depth / 2 - 0.87,
    span = p.lane / 2,
    h = 2.2;
  const outputs: { part: string; kind: "translate"; delta: V }[] = [];
  for (const s of [-1, 1]) {
    const id = "gate" + String(s),
      x = s * (span * 1.5 + 0.25),
      opts = { parent: id };
    d.group(id, "ExteriorDoor", [x, 0, z], "yard");
    // The trolley shoes must bear on grade in the open and shut positions.
    const start = d.shapes.length;
    for (const end of [-1, 1])
      d.box(
        id + ".trolley" + String(end),
        "GateTrack",
        "dark",
        [x + end * (span / 2 - 0.18), 0.082, z],
        [0.25, 0.145, 0.22],
        opts,
      );
    d.box(id + ".leaf", "DoorLeaf", "panel", [x, 1.2, z], [span, h, 0.12], opts);
    d.box(
      id + ".stripe",
      "CladdingPanel",
      "accent",
      [x, 1.9, z + 0.064],
      [span, 0.23, 0.022],
      opts,
    );
    if (!d.level) {
      for (const side of [-1, 1])
        d.box(
          id + ".frame" + String(side),
          "DoorFrame",
          "metal",
          [x + side * (span / 2 - 0.08), 1.2, z],
          [0.16, h, 0.17],
          opts,
        );
      d.beam(
        id + ".brace",
        "KneeBrace",
        "metal",
        [x - s * (span / 2 - 0.08), 0.22, z + 0.098],
        [x + s * (span / 2 - 0.08), 2.18, z + 0.098],
        0.1,
        0.065,
        opts,
      );
    }
    for (const part of d.shapes.slice(start))
      outputs.push({ part: part.id, kind: "translate", delta: [s * (span + 0.25), 0, 0] });
  }
  d.galleryControls.push({
    id: "open",
    path: ["yard", "gate"],
    label: "Truck gate",
    initial: 1,
    durationTicks: 98,
    outputs,
  });
}

/** @param d - Draft. @param p - Programme. @param site - Immutable layout.
 * The entire gate axis is free. Layer the inset lane at a distinct elevation
 * rather than intersecting two coplanar slabs at every junction. */
export function estate(d: Draft, p: Refinery, site: Site) {
  const { lane, width, depth } = p;
  const a = width / 2,
    b = depth / 2;
  d.group("yard", "IndustrialHall", [0, 0, 0], "building");
  const opts = { parent: "yard" };
  d.box("yard.apron", "Foundation", "floor", [0, -0.085, 0], [width, 0.19, depth], opts);
  d.box("yard.road", "Foundation", "tile", [0, 0.016, 0], [lane, 0.052, depth], opts);
  for (const s of [-1, 1]) {
    const x = s * (a - 2.5 - lane / 2),
      z = s * (b - 2.5 - lane / 2),
      suffix = String(s);
    d.box(
      "yard.ring" + suffix,
      "Foundation",
      "tile",
      [x, 0.015, 0],
      [lane, 0.054, depth - 5 - 2 * lane],
      opts,
    );
    for (const cross of [z, site.crossing]) {
      const front = z === cross;
      const cx = (s * ((front ? a - 2.5 : a - 2.5 - lane) + lane / 2)) / 2;
      d.box(
        "yard.cross" + suffix + (front ? ".outer" : ".inner"),
        "Foundation",
        "tile",
        [cx, 0.015, cross],
        [2 * Math.abs(cx) - lane, 0.054, lane],
        opts,
      );
      if (front)
        d.box(
          "yard.cross" + suffix + ".return",
          "Foundation",
          "tile",
          [-cx, 0.015, cross],
          [2 * Math.abs(cx) - lane, 0.054, lane],
          opts,
        );
    }
    if (p.fence !== "none") {
      const out = s * (a - 0.32),
        front = b - 0.32;
      fence(d, p, "side" + suffix, [out, 0, -front + 0.25], [out, 0, front - 0.25]);
      fence(d, p, "entry" + suffix, [s * (lane / 2 + 0.5), 0, front], [out, 0, front]);
    }
    const gateX = s * (lane / 2 + 0.25);
    d.box("yard.pillar" + suffix, "Pier", "floor", [gateX, 1.65, b - 0.35], [0.5, 3.3, 0.54], opts);
    d.box(
      "yard.trim" + suffix,
      "CladdingPanel",
      "accent",
      [gateX, 2.35, b - 0.35],
      [0.5, 0.32, 0.565],
      opts,
    );
    if (p.lighting > 0)
      d.box(
        "yard.lamp" + suffix,
        "GateLamp",
        "light",
        [gateX, 3.45, b - 0.35],
        [0.42, 0.3, 0.42],
        opts,
      );
  }
  if (p.fence !== "none") fence(d, p, "back", [-a + 0.32, 0, -b + 0.32], [a - 0.32, 0, -b + 0.32]);
  gate(d, p);
  if (p.markings && d.level < 2) {
    const strips = Math.floor(depth / 6);
    for (let i = 0; i < strips; i++) {
      const z = ((i + 0.5) / strips - 0.5) * depth;
      if (Math.abs(z - site.crossing) < lane / 2 + 1.5 || Math.abs(z) > b - lane - 4) continue;
      d.box(
        "yard.line" + String(i),
        "CladdingPanel",
        "trim",
        [0, 0.05, z],
        [0.14, 0.016, 2.6],
        opts,
      );
    }
  }
  if (p.curbs) {
    const t = site.tankYard;
    for (const s of [-1, 1]) {
      d.box(
        "yard.curbX" + String(s),
        "BundWall",
        "stone",
        [t.x + s * (t.width / 2 - 0.3), 0.33, t.z],
        [0.42, 0.66, t.depth - 0.18],
        opts,
      );
      d.box(
        "yard.curbZ" + String(s),
        "BundWall",
        "stone",
        [t.x, 0.33, t.z + s * (t.depth / 2 - 0.3)],
        [t.width - 1.02, 0.66, 0.42],
        opts,
      );
    }
  }
}
