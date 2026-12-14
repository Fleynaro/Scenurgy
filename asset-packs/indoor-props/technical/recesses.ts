import type { Workshop } from "./plan";

/** Front-access cabinet bay in the same millimetre frame as the appliance.
 * The clear cutout and fixed case are separate: the moving door never has to
 * hide a solid facade beneath it. @param g - Gallery workshop.
 * @param root - Stable prefix for the stationary case.
 * @param dimensions - Full envelope and the rectangular opening inside it. */
export function recess(
  g: Workshop,
  root: string,
  dimensions: {
    width: number;
    depth: number;
    bottom: number;
    top: number;
    x: number;
    y: number;
    clearWidth: number;
    clearHeight: number;
  },
) {
  const { width: w, depth: d, bottom, top, x, y, clearWidth: clear, clearHeight: h } = dimensions;
  const floor = y - h / 2,
    roof = y + h / 2,
    left = x - clear / 2,
    right = x + clear / 2;
  if (
    !(
      floor > bottom &&
      top > roof &&
      left > -w / 2 &&
      right < w / 2 &&
      clear > 0 &&
      h > 0 &&
      d > 12
    )
  )
    throw Error("Recess not inside cabinet");
  g.box(root + ".floor", "shell", [0, (floor + bottom) / 2, 0], [w, floor - bottom, d]);
  g.box(root + ".roof", "shell", [0, (roof + top) / 2, 0], [w, top - roof, d]);
  g.box(root + ".left", "shell", [(-w / 2 + left) / 2, y, 0], [left + w / 2, h, d]);
  g.box(root + ".right", "shell", [(w / 2 + right) / 2, y, 0], [w / 2 - right, h, d]);
  g.box(root + ".back", "steel", [x, y, -d / 2 + 6], [clear, h, 12]);
}

/** @param g - Gallery workshop. @param path - Owner of the existing face,
 * this tray and all its edges. @param label - Operator-facing name.
 * @param fit - The bay opening and front plane.
 * The side rails stop short of the cabinet face even at full draw. */
export function pullout(
  g: Workshop,
  path: string,
  label: string,
  fit: {
    x: number;
    y: number;
    z: number;
    clearWidth: number;
    clearHeight: number;
    depth: number;
    divided?: boolean;
  },
) {
  const { x, y, z, clearWidth, clearHeight, depth, divided } = fit;
  const w = clearWidth - 6,
    h = clearHeight - 5;
  if (!(w > 10 && h > 4 && depth > 8)) throw Error("No room for a tray");
  const t = Math.min(4, h / 5),
    start = z - depth;
  g.box(path + ".tray", "steel", [x, y - h / 2 + t / 2, z - depth / 2], [w, t, depth]);
  for (const side of [-1, 1]) {
    g.box(
      path + ".rail" + String(side),
      "steel",
      [x + (side * (w - t)) / 2, y + t / 2, z - depth / 2],
      [t, h - t, depth],
    );
  }
  g.box(path + ".back", "steel", [x, y + t / 2, start + t / 2], [w - 2 * t, h - t, t]);
  if (divided)
    g.box(
      path + ".divider",
      "steel",
      [x - w * 0.1, y + t / 2, z - (depth - t) / 2],
      [t, h - t, depth - t],
    );
  g.slide(path, label, [0, 0, depth * 0.8], [path]);
}
