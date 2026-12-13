import type { Vec3 } from "@scenurgy/contracts";
import type { QuartersPlan } from "../plan";
import type { Shell } from "../stock";
import { seam } from "../observation-bay";
import { origin } from "../stock";
import type { Paint } from "../identity";

const forward: Vec3 = [0, 0, 1];
/** @param k - Shell writer. @param p - Levels correspondence ring. @returns
 * One exterior-facing opening. Each height band stops at the exact contour
 * from the Levels provider; no AABB proxy or continuous panel crosses it. */
export function appendAftBulkhead(k: Shell, p: QuartersPlan) {
  const { c, socket, aperture } = p,
    { aft, halfWidth: w, upperHeight: y } = c;
  const x = socket.at[0],
    top = y + socket.height,
    half = aperture.length / 2;
  k.scope("quarters.aft", "bulkhead", socket.at);
  k.layer = "quarters.aft";
  const wall = (label: string, u: number, v: number, a: number, b: number) => {
    k.face(
      label,
      "liner",
      "armour",
      [u, a, aft],
      [v, a, aft],
      [v, b, aft],
      [u, b, aft],
      true,
      forward,
    );
  };
  wall("lower", -w, w, 0, y);
  wall("upper", -w, w, top, c.height);
  // Side glazing leans out by rake between the sill and the upper cowl.
  // Close both shoulder wedges in this very same plane; pulling the pane
  // inward to meet a rectangular wall would twist a planar window.
  for (const side of [-1, 1])
    k.face(
      "haunch." + String(side),
      "liner",
      "armour",
      [side * w, c.sill, aft],
      [side * (w + c.rake), p.head, aft],
      [side * w, c.height, aft],
      undefined,
      true,
      forward,
    );
  // Scale a complete ring, not just its X coordinates. The upper corners
  // can therefore support a visible bevel even on a square aperture.
  const edge = (i: number, margin = 0, d = 0): Vec3 => {
    const v = aperture[i];
    if (!v) throw RangeError("Missing aft profile edge");
    return [
      x + v[0] * (1 + (2 * margin) / socket.width),
      y + v[1] * (1 + margin / socket.height),
      aft + d,
    ];
  };
  for (let i = 0; i < half - 1; i++)
    for (const side of [-1, 1]) {
      const a = side < 0 ? i : aperture.length - 1 - i;
      const at = edge(a),
        to = edge(a - side);
      k.face(
        "cheek." + String(side),
        "jamb",
        "armour",
        [side * w, at[1], aft],
        at,
        to,
        [side * w, to[1], aft],
        true,
        forward,
      );
    }
  const ring = (name: string, paint: Paint, s: number, e: number, d: number, D: number) => {
    for (let i = 0; i < aperture.length - 1; i++) {
      const role = i === half - 1 ? "lintel" : "reveal";
      k.face(
        name + "." + String(i),
        role,
        paint,
        edge(i, s, d),
        edge(i + 1, s, d),
        edge(i + 1, e, D),
        edge(i, e, D),
        false,
        forward,
      );
    }
  };
  // All reveals are outside the clear opening. Paired mechanical ribs step
  // out into the upper platform; the ring remains open across the floor.
  const b = c.surround;
  ring("throat", "ink", 0, 0.12 * b, 0, 0.3);
  ring("return", "iron", 0.12 * b, 0.46 * b, 0.3, 0.38);
  ring("rim", "inset", 0.46 * b, 0.54 * b, 0.38, 0.36);
  ring("frame", "iron", 0.54 * b, b, 0.36, 0.01);
  if (!k.lod) {
    ring("flange", "pewter", 0.19 * b, 0.218 * b, 0.325, 0.335);
    ring("band", "shade", 0.61 * b, 0.69 * b, 0.329, 0.28);
  }
  const jamb = c.portalWidth / 2 + b + 0.14,
    spare = c.height - top - b;
  for (const side of [-1, 1]) {
    const tag = side < 0 ? "left" : "right";
    const X = x + side * jamb;
    k.box(
      tag + ".riser",
      "brace",
      "iron",
      [X, top + b + spare * 0.5, aft + 0.175],
      [0.52, spare, 0.35],
    );
    k.box(
      tag + ".blade",
      "lamp",
      "white",
      [X - side * 0.173, top + b + spare * 0.43, aft + 0.365],
      [0.047, spare * 0.59, 0.029],
    );
    for (let i = 0; i < 4 - k.lod; i++) {
      const py = y + (0.28 + 0.084 * i) * socket.height;
      k.box(
        tag + ".latch." + String(i),
        "insert",
        i === 2 && side === 1 ? "warm" : "ink",
        [x + side * (socket.width / 2 + 0.23 * b), py, aft + 0.344],
        [0.325 * b, 0.098, 0.038],
      );
    }
    // A tapered, deeply ribbed cheek encloses the profile without
    // covering the largest width of a square or round opening.
    const shoulder = socket.width / 2 + b * 0.47;
    const at = (v: number): Vec3 => [
      x + side * (shoulder + b * 0.52 * (1 - v)),
      y + socket.height * v,
      aft + 0.425,
    ];
    k.box(
      tag + ".reinforcement",
      "brace",
      "iron",
      at(0.5),
      [b * 0.47, socket.height, 0.125],
      0,
      false,
      [-side * b * 0.52, 0, 0],
    );
    if (k.lod !== 2)
      for (let j = 0; j < 7; j++) {
        const v = 0.085 + j * 0.114;
        k.box(
          tag + ".corrugation." + String(j),
          "insert",
          j === 4 && side > 0 ? "warm" : "inset",
          at(v),
          [b * 0.54, socket.height * 0.062, 0.161],
          0,
          false,
          [-side * b * 0.52 * 0.062, 0, 0],
        );
      }
    wing(k, tag, side, X);
  }
  for (let i = 0; i < c.hatchLights; i++) {
    const q = (i + 0.5) / c.hatchLights - 0.5;
    k.box(
      "lamp." + String(i),
      "jewel",
      "white",
      [x + q * 1.31, top + 0.285 * b, aft + 0.398],
      [Math.min(0.15, 1.03 / c.hatchLights), b * 0.27, 0.054],
    );
  }
  k.box("hood", "lintel", "iron", [x, top + b + 0.25, aft + 0.27], [jamb * 1.77, 0.49, 0.54]);
  for (let i = 0; i < c.conduits + 1; i++) {
    const q = (i + 0.5) / (c.conduits + 1) - 0.5;
    k.box(
      "grille." + String(i),
      "vent",
      "ink",
      [x + q * jamb * 1.43, top + b + 0.21, aft + 0.554],
      [(jamb * 0.94) / (c.conduits + 1), 0.24, 0.036],
    );
  }
  // The aft bulkhead ends the glass chain. Its two seam witnesses come
  // from the two *actual* sloping shoulder closure triangles above.
  const end = (side: 1 | -1) =>
    seam(
      k,
      "quarters.aft",
      { at: [w * side, 0, aft], offset: [c.rake * side, 0, 0], tangent: (side * Math.PI) / 2 },
      socket.at,
      side === 1,
    );
  return { pose: { ...origin, position: socket.at }, right: end(1), left: end(-1) };
}
/** @param k - Shared writer. @param tag - Wing name. @param side - ±X.
 * @param inner - Feet of portal ribs. These shallow side covers have opaque
 * walls behind them; unlike the central door they are not published ports. */
function wing(k: Shell, tag: string, side: number, inner: number) {
  const { c, lod } = k,
    { aft, upperHeight: y } = c;
  const start = inner + side * 0.42,
    end = side * (c.halfWidth - 0.31),
    w = Math.abs(end - start);
  const x = (u: number) => start + (end - start) * u;
  const high = c.height - y;
  const bays = Math.max(3, c.conduits + 1);
  for (let j = 0; j < bays; j++) {
    const id = tag + ".bay." + String(j);
    const u = (j + 0.5) / bays;
    k.box(
      id + ".back",
      "panel",
      j % 2 ? "armour" : "iron",
      [x(u), y + high * 0.46, aft + 0.031],
      [w / bays - 0.044, 0.88 * high, 0.05],
    );
    if (lod !== 2) {
      k.box(
        id + ".course",
        "panel",
        "ink",
        [x(u), y + high * 0.525, aft + 0.068],
        [w / bays - 0.045, high * 0.132, 0.08],
      );
      for (let j = 0; j < 2; j++)
        k.box(
          id + ".rail." + String(j),
          "pipe",
          "iron",
          [x(u + ((j - 0.5) * 0.55) / bays), y + high * 0.525, aft + 0.125],
          [0.064, high * 0.187, 0.115],
        );
      if (!lod)
        for (let m = 0; m < 5; m++) {
          k.box(
            id + ".slit." + String(m),
            "vent",
            "inset",
            [x(u), y + high * (0.48 + 0.023 * m), aft + 0.114],
            [(w / bays) * 0.43, 0.021, 0.022],
          );
        }
    }
    if (lod !== 2)
      for (let t = 0; t < 2; t++) {
        k.box(
          id + ".ports." + String(t),
          "insert",
          t === 0 ? "inset" : "shade",
          [x(u), y + high * (0.34 + t * 0.31), aft + 0.063],
          [Math.min(0.36, (w / bays) * 0.43), 0.136 * high, 0.052],
        );
      }
  }
  for (let j = 0; j < c.conduits; j++) {
    const id = tag + ".spindle." + String(j);
    const X = x((j + 1) / bays),
      middle = y + 0.54 * high;
    k.box(id, "pipe", "iron", [X, middle, aft + 0.146], [0.175, 0.81 * high, 0.16]);
    k.box(id + ".cell", "casing", "pewter", [X, middle, aft + 0.248], [0.19, 0.27 * high, 0.215]);
    const count = lod === 0 ? 6 : lod === 1 ? 3 : 1;
    for (let m = 0; m < count; m++) {
      k.box(
        id + ".band." + String(m),
        "ferrule",
        m % 2 ? "shade" : "iron",
        [X, middle + ((m + 0.5) / count - 0.5) * high * 0.252, aft + 0.246],
        [0.226, 0.056, 0.26],
      );
    }
  }
  for (let j = 0; j < 2; j++)
    k.box(
      tag + ".runner." + String(j),
      "pipe",
      "pewter",
      [x(0.5), c.height - 0.76 - 0.74 * j, aft + 0.365],
      [w * 0.89, 0.147, 0.18],
    );
  if (c.sideHatches === 2 || (side < 0 && c.sideHatches === 1)) {
    const X = x(0.7),
      wide = Math.min(1.66, w * 0.26),
      h = 2.49;
    k.box(
      tag + ".recess",
      "frame",
      "ink",
      [X, y + h * 0.5, aft + 0.244],
      [wide + 0.3, h + 0.08, 0.42],
    );
    for (const t of [-1, 1])
      k.box(
        tag + ".panel." + String(t),
        "door",
        "armour",
        [X + wide * t * 0.252, y + h * 0.46, aft + 0.46],
        [wide * 0.484, h * 0.92, 0.09],
      );
    k.box(
      tag + ".indicator",
      "jewel",
      "ember",
      [X + wide * 0.24, y + h - 0.18, aft + 0.498],
      [0.119, 0.054, 0.034],
    );
    k.box(tag + ".dado", "belt", "inset", [X, y + 0.24, aft + 0.518], [wide, 0.34, 0.032]);
  }
}
