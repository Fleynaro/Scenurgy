import { block, slab, turned } from "../../../props/shared/profiles";
import { Panel } from "./stock";
import type { BroadsidePlan, BroadsideControls } from "./plan";

/** One bay of uninterrupted walking floor. Large plates are separated by a
 * shallow dark joint; flush transverse guide marks and lugs are inlays, not
 * step obstacles. Physical contact is the actual horizontal top at Y=0. */
export function broadsideFloor(c: BroadsideControls) {
  const floor = new Panel("floor"),
    W = c.width,
    L = c.pitch,
    side = W / 2;
  floor.add("bed", "plate", "ink", block(0, -0.13, 0, W, 0.26, L), { solid: true });
  const dx = W / c.tileCols,
    dz = L / c.tileRows;
  for (let i = 0; i < c.tileCols; i++)
    for (let j = 0; j < c.tileRows; j++) {
      const x = dx * (i + 0.5) - side,
        z = dz * (j + 0.5) - L / 2,
        key = String(i) + "x" + String(j);
      floor.add(
        "tile" + key,
        "tile",
        (i + j) % 4 === 0 ? "inset" : "tread",
        block(x, -0.004, z, dx - 0.019, 0.009, dz - 0.019),
      );
      if ((i + j) % 3 === 1)
        floor.add(
          "hatch" + key,
          "plate",
          "silver",
          block(x - dx * 0.21, 0.0018, z - dz * 0.29, 0.33, 0.004, 0.047),
          { last: 0 },
        );
    }
  for (let j = 0; j < c.rails; j++) {
    const z = L * ((j + 0.5) / c.rails - 0.5),
      left = -side + 0.47,
      right = c.portalX - c.portalWidth * 0.5 - 0.31;
    const mid = (left + right) / 2,
      len = right - left,
      id = String(j);
    floor.add("slot" + id, "rail", "ink", block(mid, 0.001, z, len, 0.002, 0.34));
    for (const s of [-1, 1]) {
      floor.add(
        "guide" + id + "x" + String(s),
        "rail",
        "trim",
        block(mid, 0.004, z + s * 0.155, len, 0.007, 0.082),
      );
      floor.add(
        "silver" + id + "x" + String(s),
        "lip",
        "silver",
        block(mid, 0.008, z + s * 0.119, len, 0.002, 0.027),
        { last: 1 },
      );
    }
    for (let k = 0; k < 9; k++) {
      const x = left + ((k + 0.5) * len) / 9;
      floor.add(
        "lug" + id + "x" + String(k),
        "cap",
        "iron",
        block(x, 0.004, z, 0.102, 0.006, 0.19),
        { last: 0 },
      );
    }
  }
  for (const sign of [-1, 1]) {
    const x = c.portalX + sign * (c.portalWidth * 0.5 + 0.07);
    floor.add("path" + String(sign), "stripe", "trim", block(x, 0.0015, 0, 0.051, 0.003, L));
    for (let j = 0; j < 5; j++)
      floor.add(
        "light" + String(sign) + "x" + String(j),
        "lamp",
        j === 2 ? "cold" : "gold",
        block(x, 0.005, L * ((j + 0.5) / 5 - 0.5), 0.062, 0.007, 0.24),
        { last: 1 },
      );
  }
  return floor;
}

/** Ceiling support outriggers run across X at the module boundaries. The
 * centre remains clear for a genuine flush ceiling bracket at [*,H,0].
 * Downlights are material lobes only; there are no per-bay dynamic lights. */
export function broadsideRoof(c: BroadsideControls) {
  const d = new Panel("roof"),
    W = c.width,
    L = c.pitch,
    H = c.height;
  d.add("back", "soffit", "iron", block(0, H + 0.15, 0, W, 0.3, L), { solid: true });
  for (const s of [-1, 1]) {
    const z = s * (L * 0.5 - 0.37),
      side = String(s);
    d.add("spar" + side, "rib", "skin", block(0, H - 0.31, z, W, 0.62, 0.73), { solid: true });
    d.add("runner" + side, "bar", "trim", block(0, H - 0.671, z, W, 0.106, 0.76));
    d.add("recess" + side, "inset", "ink", block(0, H - 0.746, z, W, 0.049, 0.44), { last: 1 });
    const ceiling = (x: number, y: number, a: number, b: number, r: number) =>
      turned(
        [
          [y - a, r, r, x, z],
          [y - b, r, r, x, z],
        ],
        16,
      );
    for (let k = 0; k < c.lamps; k++) {
      const x = W * ((k + 0.5) / c.lamps - 0.5) * 0.86,
        id = side + "x" + String(k);
      d.add("shade" + id, "fixture", "ink", ceiling(x, H, 0.68, 1.12, 0.326), { solid: true });
      d.add("cover" + id, "boss", "silver", ceiling(x, H, 1.079, 1.156, 0.34), { last: 1 });
      d.add("lamp" + id, "lamp", "warm", ceiling(x, H, 1.116, 1.178, 0.224));
      d.add(
        "pilot" + id,
        "signal",
        "scarlet",
        block(x, H - 0.481, z - s * 0.379, 0.15, 0.082, 0.042),
        { last: 1 },
      );
    }
  }
  for (let i = 0; i < c.pipes; i++) {
    const x = (i % 2 ? 1 : -1) * (W * 0.5 - 1.52 - 0.811 * Math.floor(i / 2)),
      name = String(i);
    d.add("track" + name, "duct", "ink", block(x, H - 0.244, 0, 0.57, 0.49, L - 1.481), {
      solid: true,
    });
    for (const s of [-1, 1])
      d.add(
        "flange" + name + "x" + String(s),
        "lip",
        "trim",
        block(x + s * 0.278, H - 0.35, 0, 0.078, 0.16, L - 1.481),
        { last: 1 },
      );
    d.add("inset" + name, "inset", "skin", block(x, H - 0.499, 0, 0.402, 0.021, L - 1.482));
    for (let j = 0; j < 5; j++)
      d.add(
        "clamp" + name + "x" + String(j),
        "bar",
        "iron",
        block(x, H - 0.566, (L - 2) * ((j + 0.5) / 5 - 0.5), 0.69, 0.109, 0.27, 0.12),
        { last: 0 },
      );
  }
  return d;
}

/** Opaque inboard wall. Even the large dark vents have a full metal backing;
 * black recesses may not become unintended openings into the next compartment. */
export function broadsideInterior(c: BroadsideControls) {
  const d = new Panel("interior"),
    x = c.width / 2,
    L = c.pitch,
    h = c.height;
  d.add("bulkhead", "wall", "skin", block(x + 0.15, h / 2, 0, 0.3, h, L), { solid: true });
  d.add("kick", "sill", "iron", block(x - 0.156, 0.47, 0, 0.312, 0.94, L), { solid: true });
  const x0 = x - 0.029;
  for (const s of [-1, 1]) {
    const z = s * (L * 0.5 - 0.51),
      j = String(s);
    d.add(
      "brace" + j,
      "rib",
      "iron",
      slab(
        [
          [x0 - 0.39, 0],
          [x0, 0],
          [x0, h],
          [x0 - 0.39, h],
        ],
        z - 0.416,
        z + 0.416,
      ),
      { solid: true },
    );
    d.add(
      "knee" + j,
      "rib",
      "iron",
      slab(
        [
          [x0 - 0.39, h * 0.65],
          [x0 - 0.39, h],
          [x0 - 1.95, h],
        ],
        z - 0.416,
        z + 0.416,
      ),
      { solid: true },
    );
    d.add("flange" + j, "lip", "silver", block(x0 - 0.4, h * 0.292, z, 0.044, h * 0.584, 0.11), {
      last: 1,
    });
  }
  d.add("band", "stripe", "gold", block(x - 0.023, h * 0.38, 0, 0.073, h * 0.04, L - 1.783));
  d.add("vent", "grille", "ink", block(x - 0.039, h * 0.678, 0, 0.08, h * 0.246, L - 2.497));
  for (let j = 0; j < c.vents; j++) {
    const z = (L - 2.497) * ((j + 0.5) / c.vents - 0.5);
    d.add(
      "bar" + String(j),
      "bar",
      "iron",
      block(x - 0.166, h * 0.678, z, 0.218, h * 0.247, 0.118),
      { last: 1 },
    );
  }
  for (let i = 0; i < 3; i++) {
    const id = String(i),
      z = (L - 2.84) * ((i + 0.5) / 3 - 0.5);
    d.add(
      "cover" + id,
      "plate",
      "inset",
      block(x - 0.1, h * 0.223, z, 0.19, h * 0.213, (L - 2.95) / 3, 0.05),
    );
    d.add("status" + id, "signal", "cold", block(x - 0.204, h * 0.307, z, 0.049, 0.049, 0.51), {
      last: 1,
    });
  }
  return d;
}

/** A true square Levels opening. Never draw a tinted panel or invisible
 * collider across the declared clear width. The far bulkhead is separately
 * constructed and deliberately solid, with no exported socket. */
export function broadsideEnd(plan: BroadsidePlan, open: boolean) {
  const c = plan.c,
    wall = new Panel(open ? "entry" : "sealed"),
    s = open ? 1 : -1;
  const x = c.portalX,
    w = c.portalWidth,
    h = c.portalHeight,
    H = c.height,
    W = c.width;
  const pieces = [
    [-W / 2, x - w / 2],
    [x + w / 2, W / 2],
  ] as const;
  if (open) wall.hosts.push({ ...plan.port, pose: { ...plan.port.pose, position: [x, 0, 0] } });
  for (const [i, [left, right]] of pieces.entries()) {
    const a = (left + right) / 2,
      len = right - left,
      key = String(i),
      side = i ? 1 : -1;
    wall.add("back" + key, "wall", "skin", block(a, H / 2, s * 0.121, len, H, 0.242), {
      solid: true,
    });
    wall.add("plinth" + key, "wall", "iron", block(a, 0.55, s * 0.32, len, 1.1, 0.156), {
      solid: true,
    });
    wall.add("band" + key, "stripe", "gold", block(a, 0.972, s * 0.407, len, 0.134, 0.018), {
      last: 1,
    });
    const edge = x + side * (w / 2 + 0.167);
    wall.add("frame" + key, "mullion", "ink", block(edge, h * 0.5, s * 0.249, 0.334, h, 0.492), {
      solid: true,
    });
    wall.add("trim" + key, "lip", "trim", block(edge, h * 0.5, s * 0.506, 0.18, h, 0.03));
    for (let j = 0; j < 5; j++)
      wall.add(
        "light" + key + "x" + String(j),
        "signal",
        j === 4 ? "scarlet" : "cold",
        block(edge, h * (0.12 + 0.14 * j), s * 0.537, 0.051, 0.11, 0.04),
        { last: 1 },
      );
    if (len > 3) {
      const n = Math.floor(len / 2.2);
      for (let j = 0; j < n; j++) {
        const at = a + len * ((j + 0.5) / n - 0.5),
          k = key + "x" + String(j);
        wall.add(
          "plate" + k,
          "plate",
          j % 2 ? "tread" : "inset",
          block(at, H * 0.47, s * 0.265, len / n - 0.161, H * 0.61, 0.051),
          { last: 1 },
        );
        wall.add(
          "slot" + k,
          "grille",
          "ink",
          block(at, H * 0.57, s * 0.301, len / n - 0.387, 0.69, 0.037),
          { last: 1 },
        );
      }
    }
  }
  wall.add("header", "wall", "skin", block(x, (H + h) / 2, s * 0.121, w, H - h, 0.242), {
    solid: true,
  });
  wall.add("lintel", "lip", "iron", block(x, h + 0.212, s * 0.246, w + 0.677, 0.423, 0.492), {
    solid: true,
  });
  wall.add("guide", "lamp", "warm", block(x, h + 0.081, s * 0.495, w * 0.56, 0.094, 0.059));
  if (!open) {
    for (const side of [-1, 1]) {
      wall.add(
        "door" + String(side),
        "door",
        "inset",
        block(x + side * w * 0.25, h / 2, s * 0.125, w / 2, h, 0.25),
        { solid: true },
      );
      wall.add(
        "grip" + String(side),
        "bar",
        "trim",
        block(x + 0.14 * side, 0.53 * h, s * 0.288, 0.059, 0.84 * h, 0.078),
        { last: 1 },
      );
    }
  }
  return wall;
}
