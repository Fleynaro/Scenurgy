import type { Draft } from "../houses/draft";
import type { Bearing } from "./access";
import { Elevation } from "./frame";

/** @param d - Requested stock resolution.
 * @param shed - Existing court reservation, not another site request.
 * @param occupied - Open the side store and keep the adjacent rack intact.
 * Put fuel in the open end of the store rather than enlarging its footprint.
 * A longitudinal run of split billets fits between the store and the corner
 * uprights. Their cut ends look out towards the incoming yard lane. */
export function storehouse(d: Draft, shed: Bearing, occupied = false) {
  const { x, z, width, depth } = shed,
    angle = 0.108;
  const rack = Math.min(1.46, width * 0.31),
    wall = width - rack,
    mid = x - rack / 2;
  const top = occupied ? 2.36 : 2.133,
    soffit = top - 0.076 / Math.cos(angle);
  const front = z + depth / 2,
    side = x + width / 2;
  if (occupied) {
    d.box("yard.base", "Foundation", "stone", [mid, 0.026, z], [wall, 0.052, depth], {
      solid: true,
    });
    d.box(
      "yard.back",
      "ExteriorWall",
      "wood",
      [mid, 1.116, z - depth / 2 + 0.065],
      [wall, 2.128, 0.13],
      { solid: true },
    );
    for (const s of [-1, 1]) {
      d.box(
        "yard.return" + String(s),
        "ExteriorWall",
        "wood",
        [mid + (s * (wall - 0.13)) / 2, 1.116, z + 0.065],
        [0.13, 2.128, depth - 0.13],
        { solid: true },
      );
      const w = (wall - 1.25) / 2 - 0.13;
      d.box(
        "yard.face" + String(s),
        "ExteriorWall",
        "wood",
        [mid + s * (0.625 + w / 2), 1.061, front - 0.065],
        [w, 2.018, 0.13],
        { solid: true },
      );
    }
    d.box("yard.header", "DoorLintel", "beam", [mid, 2.035, front - 0.063], [1.25, 0.148, 0.136], {
      solid: true,
    });
  } else
    d.box("yard.store", "ExteriorWall", "wood", [mid, 0.987, z], [wall, 1.974, depth], {
      solid: true,
    });
  d.box("yard.roof", "RoofPlane", "roof", [x, top, z], [width + 0.26, 0.152, depth + 0.26], {
    rotateX: angle,
  });
  // A tilted, slightly proud cap closes the wedge above the level boards:
  // at z=-0.92 the soffit rises by 10 cm, a visible slit without the cap.
  d.box(
    "yard.cap",
    "WallPlate",
    "beam",
    [mid, soffit - 0.111, z],
    [wall + 0.024, 0.255, depth + 0.025],
    { rotateX: angle },
  );
  for (const s of [-1, 1]) {
    const end = s < 0 ? "back" : "front";
    const v = s * (depth / 2 - 0.069),
      h = soffit - v * Math.tan(angle) + 0.012;
    d.box(
      "yard.corner." + end,
      "CornerPost",
      "beam",
      [side - 0.082, h / 2, z + v],
      [0.136, h, 0.132],
    );
    d.box(
      "yard.post." + (s < 0 ? "left" : "right"),
      "CornerPost",
      "beam",
      [mid + s * (wall / 2 - 0.071), 0.978, front - 0.024],
      [0.136, 1.956, 0.134],
    );
    d.box(
      "yard.tie." + end,
      "TieBeam",
      "beam",
      [side - rack / 2, h - 0.064, z + v],
      [rack, 0.136, 0.126],
    );
    if (d.level !== 2)
      d.beam(
        "yard.brace." + end,
        "Brace",
        "beam",
        [side - 0.094, h - 0.486, z + v],
        [side - 0.46, h - 0.093, z + v],
        0.088,
        0.082,
      );
  }
  const board = new Elevation(d, 0, [mid, 0, front]);
  if (!occupied) board.panel("yard.leaf", "beam", 0, 0.91, 0.001, 1.251, 1.82, 0.033, "DoorLeaf");
  if (!occupied && d.level < 2) {
    board.brace("yard.brace", -0.56, 0.248, 0.56, 1.706, 0.042, 0.128, "wood");
    for (const i of [0, 1])
      board.panel(
        "yard.hinge." + String(i),
        "metal",
        0,
        0.16 + 1.53 * i,
        0.047,
        1.211,
        0.062,
        0.032,
        "Hinge",
      );
  }
  d.box("yard.rack", "FloorSlab", "stone", [side - rack / 2, 0.081, z], [rack, 0.162, depth]);
  if (d.level === 2) {
    d.box(
      "yard.fuel",
      "Billets",
      "wood",
      [side - rack / 2, 0.656, z],
      [rack - 0.104, 0.988, depth - 0.316],
    );
    return;
  }
  // Stable across tiers: five alternating bond rows, the last two shorter.
  // Cut faces are a lighter sapwood swatch, not emissive decals.
  const cut = new Elevation(d, 1, [side, 0, z]);
  const step = (depth - 0.35) / 6;
  for (let i = 0; i < 5; i++) {
    const n = i < 3 ? 6 : 9 - i;
    const y = 0.162 + (i + 0.5) * 0.193;
    for (let j = 0; j < n; j++) {
      const u = (j - (n - 1) * 0.5) * step,
        end = -0.026 - 0.021 * ((i * 3 + j * 7) % 4);
      const id = "yard.wood." + String(i) + "." + String(j);
      const length = rack + end - 0.035;
      d.box(
        id,
        "Billet",
        (i + j) % 3 ? "wood" : "beam",
        [side + end - length / 2, y, z - u],
        [length, 0.193, step - 0.017],
      );
      if (d.level === 0)
        cut.panel(id + ".end", "trim", u, y, end + 0.001, step - 0.036, 0.164, 0, "Endgrain");
    }
  }
}
