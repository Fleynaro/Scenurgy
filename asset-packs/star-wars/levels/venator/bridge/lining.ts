import type { TowerStock } from "./stock";
import type { VenatorBridgeControls as Bridge } from "./controls";

/** @param f - Pressure shell fabricator. Integrated architectural fittings
 * repeat on a shared pitch. Side consoles cantilever over solid side decks,
 * never into the recessed wells or the approach aperture. */
export function bulkheads(f: TowerStock, c: Bridge) {
  const W = c.width / 2,
    D = c.depth / 2,
    H = c.height - 0.18;
  const run = 2 * D - 0.92;
  for (const s of [-1, 1]) {
    const name = s === 1 ? "bridge.starboard" : "bridge.port";
    const x = (d: number) => s * (W - d);
    f.box(name, "wall", "shell", [x(0.1), H / 2, -0.16], [0.2, H, run], true);
    const pitch = run / c.flankBays;
    for (let i = 0; i < c.flankBays; i++) {
      const id = name + ".bay." + String(i),
        z = -D + 0.3 + (i + 0.5) * pitch;
      f.name(id, "bay", [x(0.2), 0, z]);
      f.box(id + ".base", "panel", "rib", [x(0.51), 0.44, z], [0.62, 0.88, pitch - 0.05], true);
      f.box(
        id + ".console",
        "console",
        "panel",
        [x(0.65), 0.91, z],
        [0.9, 0.13, pitch - 0.025],
        true,
      );
      f.box(id + ".frame", "housing", "rib", [x(0.25), 2.21, z], [0.1, 2.2, pitch * 0.77]);
      f.box(id + ".screen", "screen", "matte", [x(0.313), 2.21, z], [0.026, 1.78, pitch * 0.65]);
      f.box(id + ".legend", "screen", "blue", [x(0.331), 2.63, z], [0.01, 0.055, pitch * 0.58]);
      if (f.lod < 2) {
        const count = Math.max(2, Math.ceil(pitch / 0.48));
        for (let j = 0; j < count; j++) {
          const lane = ((j + 0.5) / count - 0.5) * pitch * 0.61;
          f.box(
            id + ".display." + String(j),
            "screen",
            "panel",
            [x(0.335), 2.08, z + lane],
            [0.018, 0.94, (pitch * 0.56) / count],
          );
          f.box(
            id + ".display." + String(j) + ".code",
            "lamp",
            j % 3 ? "lamp" : "red",
            [x(0.353), 2.34, z + lane],
            [0.018, 0.12, (pitch * 0.47) / count],
          );
          if (f.lod === 0)
            for (let k = 0; k < 5; k++)
              f.box(
                id + ".display." + String(j) + ".line." + String(k),
                "screen",
                (j + k) % 3 ? "blue" : "lamp",
                [x(0.35), 1.73 + k * 0.11, z + lane],
                [0.012, 0.031, (pitch * (k % 2 ? 0.19 : 0.4)) / count],
              );
        }
        for (let j = 0; j < c.switches; j++) {
          const lane = (j + 0.5) / c.switches - 0.5;
          f.box(
            id + ".control." + String(j),
            "switch",
            j % 4 ? "lamp" : "red",
            [x(0.89), 0.985, z + lane * pitch * 0.71],
            [0.116, 0.02, Math.min(0.12, (pitch * 0.49) / c.switches)],
          );
        }
      }
      f.box(
        id + ".return",
        "jamb",
        "panel",
        [x(0.36), H * 0.5, z - pitch * 0.5 + 0.063],
        [0.32, H, 0.126],
      );
    }
    // Short horizontal services across each half of the rear bulkhead. Their
    // physical backing is the wall already constructed around the door.
    const width = W - c.portalWidth / 2 - 1.4;
    const ax = s * (W / 2 + c.portalWidth / 4);
    f.box(name + ".aft", "housing", "rib", [ax, 1.85, -D + 0.36], [width, 2.35, 0.12]);
    const panels = Math.ceil(width / 1.35);
    for (let i = 0; i < panels; i++) {
      const px = ax + width * ((i + 0.5) / panels - 0.5);
      const post = name + ".aft.panel." + String(i);
      f.box(post, "panel", "panel", [px, 1.85, -D + 0.441], [width / panels - 0.045, 2.14, 0.042]);
      if (f.lod < 2) {
        f.box(
          post + ".key",
          "screen",
          i % 3 ? "lamp" : "blue",
          [px, 2.58, -D + 0.471],
          [(width * 0.61) / panels, 0.11, 0.018],
        );
        for (let j = 0; j < 7; j++)
          f.box(
            post + ".rib." + String(j),
            "vent",
            "matte",
            [px, 1.04 + j * 0.1, -D + 0.47],
            [(width * 0.74) / panels, 0.058, 0.016],
          );
      }
    }
  }
  // Lower-viewing rail is segmented and slopes away from the observer.
  // Its rack lands on the supporting sill, leaving the full central sightline.
  const span = c.width - 2.4,
    pitch = span / c.panes,
    front = D - 0.62;
  for (let i = 0; i < c.panes; i++) {
    const x = (i - (c.panes - 1) / 2) * pitch;
    const id = "bridge.visor.console." + String(i);
    f.box(
      id,
      "console",
      "panel",
      [x, c.sill * 0.43, front - 0.35],
      [pitch - 0.015, c.sill * 0.86, 0.7],
      true,
    );
    // Local transverse direction is X; the sloped member's thickness is
    // measured in its own normal direction, not relative to the floor.
    f.beam(
      id + ".fascia",
      "plate",
      "rib",
      [x, c.sill * 0.4, front - 0.95],
      [x, c.sill + 0.21, front - 0.66],
      pitch - 0.018,
      0.11,
      true,
    );
    for (const k of [-1, 1]) {
      const px = x + k * pitch * 0.4;
      f.beam(
        id + ".bar." + String(k),
        "lamp",
        "lamp",
        [px, c.sill * 0.4 + 0.03, front - 1.01],
        [px, c.sill + 0.17, front - 0.75],
        k === 1 ? 0.075 : 0.04,
        0.016,
      );
    }
    if (f.lod < 2)
      for (let j = 0; j < 7; j++) {
        const px = x + (j - 3) * pitch * 0.071;
        f.beam(
          id + ".vent." + String(j),
          "grille",
          "matte",
          [px, c.sill * 0.4 + 0.08, front - 0.995],
          [px, c.sill + 0.1, front - 0.771],
          pitch * 0.04,
          0.022,
        );
      }
    if (f.lod === 0)
      for (let j = 0; j < 4; j++)
        f.box(
          id + ".key." + String(j),
          "button",
          j === 1 ? "red" : "blue",
          [x + (j - 1.5) * 0.086, c.sill + 0.16, front - 0.775],
          [0.06, 0.049, 0.032],
        );
  }
}

/** The overhead follows the reference's alternating ribs, long service
 * trunks and grouped lamp cassettes. No image of a lamp is painted onto
 * the pressure shell. Flexible wing passages are clear of all supports. */
export function overhead(f: TowerStock, c: Bridge) {
  const H = c.height - 0.18,
    D = c.depth / 2;
  const id = "bridge.roof";
  f.box(id, "roof", "shell", [0, H + 0.09, -0.16], [c.width, 0.18, c.depth - 0.92], true);
  // End walls are the final closure for the 300 mm aft and 620 mm bow rebates.
  const span = c.aisle / 2 + c.wellWidth + 1.12;
  for (let j = 0; j < c.ribs; j++) {
    const z = -D * 0.42 + D * 0.92 * (j / c.ribs);
    const arch = id + ".arch." + String(j);
    f.name(arch, "frame", [0, 0, z]);
    for (const s of [-1, 1]) {
      const x = s * span,
        knee = s * (span - c.beamRake);
      f.beam(
        arch + ".lower." + String(s),
        "rib",
        "rib",
        [x, 0.035, z],
        [knee, H * 0.5, z],
        0.56,
        0.5,
        true,
      );
      f.beam(
        arch + ".upper." + String(s),
        "rib",
        "rib",
        [knee, H * 0.5, z],
        [x, H - 0.18, z],
        0.56,
        0.5,
        true,
      );
      f.box(arch + ".foot." + String(s), "trim", "panel", [x, 0.104, z], [0.78, 0.208, 0.67], true);
      f.box(
        arch + ".knee." + String(s),
        "trim",
        "panel",
        [knee, H * 0.5, z],
        [0.61, 0.18, 0.54],
        true,
      );
      if (f.lod < 2)
        for (const end of [-1, 1]) {
          const p = z + 0.253 * end;
          f.beam(
            arch + ".seam." + String(s) + "." + String(end),
            "trim",
            "panel",
            [x, 0.1, p],
            [knee, H * 0.5, p],
            0.34,
            0.015,
          );
          f.beam(
            arch + ".line." + String(s) + "." + String(end),
            "trim",
            "panel",
            [knee, H * 0.5, p],
            [x, H - 0.18, p],
            0.34,
            0.015,
          );
        }
    }
    f.box(arch + ".beam", "beam", "rib", [0, H - 0.22, z], [2 * span + 0.68, 0.44, 0.54], true);
  }
  if (c.conduits)
    for (const side of [-1, 1]) {
      const x = side * (span - c.beamRake - 1.28),
        y = H - 0.5 - c.pipeRadius;
      const name = id + ".pipe." + String(side);
      const n = f.lod === 0 ? 16 : f.lod === 1 ? 10 : 6;
      f.drum(
        name,
        "pipe",
        "panel",
        [x, y, -D + 0.3],
        "z",
        c.depth - 0.92,
        [c.pipeRadius, c.pipeRadius],
        n,
      );
      const bands = Math.ceil((c.depth - 0.92) / 3.1);
      for (let j = 0; j < bands; j++) {
        const z = -D + 0.3 + ((j + 0.5) * (c.depth - 0.92)) / bands;
        const r = c.pipeRadius + 0.04;
        f.drum(
          name + ".clamp." + String(j),
          "collar",
          "rib",
          [x, y, z - 0.065],
          "z",
          0.13,
          [r, r],
          n,
        );
        f.box(name + ".mount." + String(j), "housing", "rib", [x, H - 0.26, z], [0.18, 0.52, 0.13]);
      }
    }
  const pitch = (2 * (span - c.beamRake - 2)) / c.lampCount;
  for (let row = 0; row < c.lampRows; row++) {
    const z = -D + 0.65 + ((row + 0.5) * (c.depth - 1.6)) / c.lampRows;
    const name = id + ".bank." + String(row);
    f.box(name, "housing", "panel", [0, H - 0.29, z], [pitch * c.lampCount + 0.3, 0.58, 1.01]);
    for (let j = 0; j < c.lampCount; j++) {
      const x = (j - (c.lampCount - 1) / 2) * pitch;
      const k = name + ".lamp." + String(j);
      f.box(k, "lamp", "lamp", [x, H - 0.61, z], [pitch * 0.46, 0.06, 0.74]);
      if (f.lod < 2)
        for (const side of [-1, 1])
          f.box(
            k + ".edge." + String(side),
            "trim",
            "bevel",
            [x + side * pitch * 0.264, H - 0.6, z],
            [0.018, 0.04, 0.8],
          );
      if (f.lod === 0)
        for (const side of [-1, 1])
          for (let i = 0; i < 4; i++)
            f.box(
              k + ".vent." + String(side) + "." + String(i),
              "vent",
              "matte",
              [x + side * pitch * 0.388, H - 0.586, z + (i - 1.5) * 0.16],
              [pitch * 0.13, 0.012, 0.074],
            );
    }
  }
}
