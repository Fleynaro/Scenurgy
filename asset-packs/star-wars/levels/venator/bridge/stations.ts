import type { TowerStock } from "./stock";
import type { VenatorBridgeControls as Bridge } from "./controls";

/** Repeating recessed consoles. The screen and switches face inward across
 * the pit. Deck access is along the opposite side, beside the centre aisle.
 * @param side - -1 port or +1 starboard. @param x - Outer inside wall.
 * @param a,b - Usable fore-aft interval *after* reserving the stairs. */
export function stations(
  f: TowerStock,
  c: Bridge,
  side: number,
  x: number,
  a: number,
  b: number,
  id: string,
) {
  const pitch = (b - a) / c.stations;
  const y = -c.wellDepth;
  for (let i = 0; i < c.stations; i++) {
    const k = id + ".station." + String(i),
      z = a + (i + 0.5) * pitch;
    const pt = (v: number) => x - side * v;
    f.name(k, "console", [x, y, z]);
    // The narrow service projection and the deeper desk lip are real solids.
    f.box(
      k + ".stanchion",
      "panel",
      "rib",
      [pt(0.115), y + 0.65, z],
      [0.23, 1.3, pitch * 0.94],
      true,
    );
    f.box(k + ".desk", "panel", "panel", [pt(0.4), y + 0.8, z], [0.8, 0.22, pitch * 0.97], true);
    f.box(k + ".screen", "screen", "blue", [pt(0.238), y + 1.12, z], [0.016, 0.29, pitch * 0.7]);
    if (f.lod < 2) {
      f.box(
        k + ".display",
        "screen",
        "lamp",
        [pt(0.255), y + 1.16, z],
        [0.018, 0.025, pitch * 0.54],
      );
      f.box(k + ".return", "trim", "bevel", [pt(0.807), y + 0.81, z], [0.014, 0.04, pitch * 0.93]);
      for (let j = 0; j < c.switches; j++)
        f.box(
          k + ".key." + String(j),
          "switch",
          j % 3 ? "lamp" : "red",
          [pt(0.615), y + 0.923, z + ((j + 0.5) / c.switches - 0.5) * pitch * 0.78],
          [0.095, 0.026, Math.min(0.08, (pitch * 0.53) / c.switches)],
        );
    }
    if (f.lod === 0)
      for (let j = 0; j < 4; j++)
        f.box(
          k + ".vent." + String(j),
          "vent",
          "matte",
          [pt(0.24), y + 0.22 + 0.075 * j, z],
          [0.02, 0.035, pitch * 0.65],
        );
    // The stacked readout has no independent floor footprint. Its
    // height is fitted to the strip left between the workstation and
    // the 220 mm deck beam; even a shallow well preserves that beam.
    const available = c.wellDepth - 1.54;
    f.box(
      k + ".strip",
      "housing",
      "panel",
      [pt(0.066), y + 1.31 + available / 2, z],
      [0.132, available, pitch * 0.92],
    );
    if (f.lod < 2) {
      const n = Math.max(2, Math.floor(pitch / 0.26));
      for (let j = 0; j < n; j++) {
        const offset = (j + 0.5) / n - 0.5;
        const tag = k + ".strip.tile." + String(j);
        const px = z + offset * pitch * 0.84;
        f.box(
          tag,
          "screen",
          (j + i) % 4 === 0 ? "red" : "lamp",
          [pt(0.14), y + 1.31 + available * 0.67, px],
          [0.016, available * 0.31, (pitch * 0.68) / n],
        );
        if (f.lod === 0)
          f.box(
            tag + ".line",
            "screen",
            (j + i) % 3 === 0 ? "blue" : "lamp",
            [pt(0.14), y + 1.31 + available * 0.3, px],
            [0.016, available * 0.086, (pitch * 0.41) / n],
          );
      }
    }
    // Inner wall repeats readouts but not another obstructing set of desks.
    const inner = (side * c.aisle) / 2;
    f.box(
      k + ".register",
      "panel",
      "panel",
      [inner + side * 0.022, y + c.wellDepth * 0.52, z],
      [0.044, c.wellDepth * 0.76, pitch * 0.93],
    );
    if (f.lod < 2)
      for (let j = 0; j < 4; j++) {
        const h = y + c.wellDepth * (0.38 + 0.1 * j);
        f.box(
          k + ".register.line." + String(j),
          "screen",
          j === 1 ? "red" : "lamp",
          [inner + side * 0.05, h, z],
          [0.012, 0.085, pitch * (j % 2 ? 0.32 : 0.7)],
        );
      }
  }
}

/** @param f - Fabricator. An architectural plotting station, not equipment
 * or a free-standing vehicle. A bounded ring leaves two clear bypasses
 * before the centre aisle. There are no moving parts or holographic cards. */
export function plinth(f: TowerStock, c: Bridge) {
  const H = c.plinthHeight,
    R = c.plinthRadius,
    z = -c.depth * 0.302,
    id = "bridge.plinth";
  f.name(id, "plinth", [0, 0, z]);
  // The circular base is a measured contact solid at every LOD. Outer
  // trim and indicators reduce independently, not the supporting footprint.
  f.drum(id + ".base", "plinth", "panel", [0, 0, z], "y", H * 0.64, [R * 0.56, R * 0.45], 24, true);
  f.drum(id + ".rim", "ring", "rib", [0, H * 0.64, z], "y", H * 0.13, [R * 0.86, R], 24, true);
  f.drum(
    id + ".chart",
    "console",
    "shell",
    [0, H * 0.77, z],
    "y",
    H * 0.23,
    [R * 0.78, R * 0.55],
    24,
    true,
  );
  f.drum(id + ".face", "screen", "panel", [0, H, z], "y", 0.026, [R * 0.45, R * 0.45], 24);
  if (f.lod < 2)
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6;
      const p = [Math.sin(t) * R * 0.86, H * 0.785, z + Math.cos(t) * R * 0.86] as const;
      f.box(id + ".key." + String(i), "switch", i % 3 ? "red" : "blue", p, [0.07, 0.03, 0.07]);
      if (f.lod === 0)
        f.box(
          id + ".index." + String(i),
          "button",
          i % 2 ? "lamp" : "blue",
          [Math.sin(t) * R * 0.36, H + 0.038, z + Math.cos(t) * R * 0.36],
          [0.04, 0.024, 0.04],
        );
    }
}
