import type { VenatorBridgeControls as Bridge } from "./controls";
import type { TowerStock } from "./stock";
import { visor } from "./visor";
import { plinth, stations } from "./stations";
import { bulkheads, overhead } from "./lining";

/** Subdivide the structural deck only where there is an actual hole.
 * Positions are relative to the central deck at Y=0; no floating overlays
 * can make a pit that is still backed by a flat collision slab look open. */
function floor(f: TowerStock, c: Bridge) {
  const W = c.width / 2,
    D = c.depth / 2,
    span = c.aisle / 2;
  // 33% aft land for entry and plinth, 18% forward observation platform.
  // Even the shortest allowed station run leaves room for all fifteen treads.
  const a = -0.34 * D,
    b = 0.64 * D;
  const id = "bridge.deck";
  f.name(id, "deck", [0, 0, 0]);
  const plate = (suffix: string, x0: number, x1: number, z0: number, z1: number) => {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2,
      w = x1 - x0,
      d = z1 - z0;
    const key = id + "." + suffix;
    f.box(key, "floor", "deck", [x, -0.11, z], [w, 0.22, d], true);
    // Shallow score lines belong to the plate finish rather than gameplay.
    if (f.lod < 2) {
      const bays = Math.ceil(d / c.deckPitch);
      for (let i = 1; i < bays; i++)
        f.box(
          key + ".joint." + String(i),
          "seam",
          "panel",
          [x, 0.001, z0 + (d * i) / bays],
          [w - 0.025, 0.002, 0.014],
        );
      if (f.lod === 0) {
        const count = Math.ceil(w / (c.deckPitch * 1.38));
        for (let i = 1; i < count; i++)
          f.box(
            key + ".line." + String(i),
            "seam",
            "panel",
            [x0 + (w * i) / count, 0.0016, z],
            [0.013, 0.0032, d - 0.024],
          );
        for (const sign of [-1, 1])
          for (let i = 0; i < bays; i++)
            f.box(
              key + ".strap." + String(sign) + "." + String(i),
              "trim",
              "rib",
              [x + sign * (w / 2 - 0.108), 0.003, z0 + (d * (i + 0.5)) / bays],
              [0.13, 0.006, 0.038],
            );
      }
    }
  };
  plate("approach", -W, W, -D, a);
  plate("bow", -W, W, b, D);
  plate("walk", -span, span, a, b);
  for (const s of [-1, 1]) {
    const key = id + (s === 1 ? ".right" : ".left");
    const outside = span + c.wellWidth,
      x = s * (span + c.wellWidth / 2),
      y = -c.wellDepth;
    if (s > 0) plate("starboard", outside, W, a, b);
    else plate("port", -W, -outside, a, b);
    f.name(key, "well", [x, y, (a + b) / 2]);
    // Seal every vertical cut face from the pit floor to the deck soffit.
    // All liner thickness lives under the surrounding deck, never in the void.
    const h = c.wellDepth - 0.22;
    f.box(
      key + ".floor",
      "floor",
      "rib",
      [x, y - 0.1, (a + b) / 2],
      [c.wellWidth + 0.24, 0.2, b - a + 0.24],
      true,
    );
    for (const end of [-1, 1]) {
      const px = s * (end < 0 ? span - 0.06 : outside + 0.06);
      f.box(
        key + ".lining." + String(end),
        "wall",
        "panel",
        [px, y + h / 2, (a + b) / 2],
        [0.12, h, b - a],
        true,
      );
      f.box(
        key + ".bulkhead." + String(end),
        "wall",
        "panel",
        [x, y + h / 2, end === -1 ? a - 0.06 : b + 0.06],
        [c.wellWidth + 0.24, h, 0.12],
        true,
      );
      f.box(
        key + ".edge." + String(end),
        "trim",
        "rib",
        [px, 0.003, (a + b) / 2],
        [0.075, 0.006, b - a],
      );
    }
    // Each run starts at the aft edge, level with a conventional first
    // downward step. The centreline clear lane is never eaten by these steps.
    const tread = 0.285,
      rise = c.wellDepth / c.stairCount;
    for (let i = 0; i < c.stairCount - 1; i++) {
      const h = c.wellDepth - rise * (i + 1),
        z = a + tread * (i + 0.5);
      f.box(
        key + ".step." + String(i),
        "tread",
        "deck",
        [x, y + h / 2, z],
        [c.stairWidth, h, tread],
        true,
      );
      if (f.lod < 2)
        f.box(
          key + ".step." + String(i) + ".edge",
          "trim",
          "bevel",
          [x, y + h + 0.002, z + 0.119],
          [c.stairWidth - 0.02, 0.004, 0.032],
        );
    }
    stations(f, c, s, s * outside, a + (c.stairCount - 1) * tread + 0.12, b - 0.16, key);
  }
}

/** @param c - Checked independent dimensions. The aft bay has a real
 * through-opening in both projections. All other walls are closed. */
export function drawBridge(f: TowerStock, c: Bridge) {
  const W = c.width / 2,
    D = c.depth / 2,
    w = c.portalWidth / 2,
    h = c.portalHeight;
  floor(f, c);
  const entry = "bridge.entry";
  f.name(entry, "entry", [0, 0, -D]);
  for (const s of [-1, 1]) {
    const x = (s * (W + w)) / 2;
    f.box(
      entry + ".wing." + String(s),
      "wall",
      "shell",
      [x, h / 2, -D + 0.15],
      [W - w, h, 0.3],
      true,
    );
    f.box(
      entry + ".seal." + String(s),
      "seal",
      "rib",
      [s * (w + 0.115), h / 2, -D + 0.39],
      [0.23, h, 0.18],
      true,
    );
    f.box(
      entry + ".guide." + String(s),
      "lamp",
      "lamp",
      [s * (w + 0.115), h * 0.62, -D + 0.488],
      [0.056, h * 0.54, 0.016],
    );
  }
  f.box(
    entry + ".crown",
    "crown",
    "shell",
    [0, (c.height + h) / 2, -D + 0.15],
    [c.width, c.height - h, 0.3],
    true,
  );
  f.box(entry + ".head", "trim", "rib", [0, h + 0.13, -D + 0.39], [2 * w + 0.46, 0.26, 0.18], true);
  visor(f, c);
  bulkheads(f, c);
  overhead(f, c);
  if (c.chartPlinth) plinth(f, c);
}
