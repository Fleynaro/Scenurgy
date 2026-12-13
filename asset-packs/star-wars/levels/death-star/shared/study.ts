import type { GalleryStage, GalleryValues } from "@scenurgy/asset-sdk";
import { interiorStage, type InteriorCamera } from "../../shared/interior-stage";
import type { StationPlan } from "../station/plan";

/** Gallery framing comes from the finished envelope and the same physical
 * landmarks the builders use. These views don't participate in construction.
 * @param plan - One local station bay, including its approach and rise.
 * @returns A self-contained view without reading meshes or scene state. */
export function stationStudy(plan: StationPlan): GalleryStage {
  const { c, kind, x, z, rise } = plan;
  const h = c.height;
  // Keep the walk axis clear of the radial table. The desk occupies the
  // left corner at 61% of the half span. Operations has its dais instead
  // at the far right and the well's bridge crosses X rather than Z.
  let camera: InteriorCamera | undefined;
  if (kind === "shaft") camera = [-0.82 * x, 1.82, 1.12, 0.18 * x, h * 0.17, -0.75, 1.2];
  else if (kind === "control" || kind === "briefing") {
    const tableZ = kind === "control" || c.left ? -0.61 * z : 0;
    camera = [0.3, 2.25, tableZ + (tableZ ? 4.7 : -4.7), -0.61 * x, 1.88, tableZ, 1.01];
  } else if (kind === "operations") camera = [x - 7, 2.65, z - 9.5, x - 3.1, 1.57, z - 2.85, 0.98];
  else if (kind === "instrument") camera = [x - 7.6, 1.7, 0, x - 0.6, 1.8, z * 0.53, 0.91];
  // A fixed lamphouse is not a fixture per lens. The neutral and warm
  // sources only approximate bounced light in the bounded viewing bay.
  return interiorStage({
    width: c.width,
    depth: c.depth,
    height: Math.min(h, 11),
    rise,
    cutaway: c.cutaway,
    ...(camera && { camera }),
    tint: c.warmth > 0 ? 0xffddba : 0xb9d8ff,
    accent: kind === "control" ? 0x78c6ff : 0xc2d8ff,
    glow: c.intensity,
  });
}

/** @param v - Admitted dimensions from one of the flight cards.
 * @returns Geometry-independent illumination shared by bay and overlook. */
export function bayStudy(v: GalleryValues): GalleryStage {
  const width = Number(v.width),
    height = Number(v.height),
    depth = Number(v.depth);
  // Looking diagonally down the staging line exposes a real observation
  // sill. Narrow overlooks instead use the same aisle pose as a corridor.
  const camera: InteriorCamera | undefined =
    width > depth / 2
      ? [
          -0.34 * width,
          0.205 * height,
          -0.405 * depth,
          0.085 * width,
          0.32 * height,
          0.11 * depth,
          1.08,
        ]
      : undefined;
  return interiorStage({
    width,
    height,
    depth,
    ...(camera && { camera }),
    cutaway: !!v.cutaway,
    tint: 0xaecfff,
    accent: 0xffc793,
    glow: Number(v.intensity),
  });
}

/** @param v - Visual channel length, polarity and dimmer.
 * @returns A standing view from the actual guarded walkway at z = -4.1. */
export function channelStudy(v: GalleryValues): GalleryStage {
  const depth = Number(v.span),
    s = v.east ? 1 : -1;
  return interiorStage({
    width: 11,
    height: 6.7,
    depth,
    heading: (s * Math.PI) / 2,
    center: [0, 0, -0.5],
    camera: [-0.32 * depth * s, 1.72, -4.12, 0.06 * depth * s, 1.91, -0.4, 1.12],
    tint: 0xb4ff80,
    accent: 0xa0ffc7,
    glow: Number(v.intensity),
    cutaway: !!v.cutaway,
  });
}

/** @param v - Complete two-wing plan controls.
 * @returns Look through the actual eastern overlook into the assembled
 * bay, from the same elevation and window frame as the joined modules. */
export function overlookStudy(v: GalleryValues): GalleryStage {
  const depth = Number(v.depth),
    width = Number(v.width),
    upper = Number(v.upper),
    height = Number(v.height),
    z = 23 + depth / 2;
  const panes = Number(v.panes);
  // Stand at the middle of a real pane, never inside a mullion. Even
  // pane counts have a centre post, so move by half a bay in that case.
  const viewZ = z - (panes % 2 ? 0 : (depth * Number(v.window)) / (2 * panes));
  return interiorStage({
    width,
    height,
    depth,
    center: [67 + width / 2, 0, z],
    cutaway: !!v.cutaway,
    camera: [64.36, upper + 1.73, viewZ, 67 + width * 0.44, 3.2, z + depth * 0.28, 1.08],
    tint: 0xb4d8ff,
    accent: 0xffc495,
    glow: Number(v.intensity),
  });
}
