import type { GalleryStage, GalleryValues } from "@scenurgy/asset-sdk";
import { interiorStage, type InteriorCamera } from "../shared/interior-stage";
import type { CorridorPlan } from "./corridors/plan";
import type { TowerSettings } from "./towers/controls";
import type { LiftPlan } from "./lift/plan";
import type { Controls } from "./hangar/controls";

/** @param draft - Admitted local envelope and independent lamp controls.
 * @returns A live, two-source study of one hall or annex. Use a mezzanine
 * when present; otherwise walk in from the native -Z opening. Neither the
 * title of a preset nor a map location participates in framing. */
export function hallStudy(draft: GalleryValues): GalleryStage {
  const width = Number(draft.width),
    depth = Number(draft.depth),
    height = Number(draft.height),
    drop = Number(draft.drop ?? 0);
  let camera: InteriorCamera | undefined;
  if (typeof draft.tier === "number") {
    const level = draft.tier * height;
    camera = [
      -0.1 * width,
      level + 1.9,
      -0.41 * depth,
      0.045 * width,
      level + 0.31,
      0.1 * depth,
      0.97,
    ];
  } else if (typeof draft.upper === "number") {
    const level = draft.upper;
    camera = [
      -width * 0.035,
      level + 1.9,
      -depth * 0.426,
      width * 0.055,
      level + 2.5,
      depth * 0.23,
      1.06,
    ];
  } else if (typeof draft.rise === "number") {
    // Aim just above the crest to keep the risers and roof apertures
    // legible when the director changes the actual rise of the flight.
    camera = [
      -0.1 * width,
      Math.min(2.68, 0.26 * height),
      -0.39 * depth,
      0.074 * width,
      draft.rise + 1.7,
      0.214 * depth,
      1.07,
    ];
  } else if (drop > 0) {
    // A sunken floor moves the object of interest down, not the eye.
    camera = [
      width * 0.12,
      1.86,
      -depth * 0.407,
      -width * 0.032,
      1.71 - drop * 0.73,
      depth * 0.04,
      1.14,
    ];
  }
  return interiorStage({
    // The archive is lined by upper balustrades; keep the practical
    // sources in the clear nave rather than immediately beside a post.
    width: typeof draft.tier === "number" ? width * 0.59 : width,
    height,
    depth,
    cutaway: !!draft.cutaway,
    ...(camera && { camera }),
    tint: Number(draft.softLight),
    accent: Number(draft.coolLight),
    glow: Number(draft.emission) * 0.77,
  });
}

/** @param p - Admitted repeated bays with zero or more flights.
 * @returns Entry view measured against an actual first landing rather than
 * an interpolated slope that would float above long, repeated stairs. */
export function corridorStudy(p: CorridorPlan): GalleryStage {
  const { c, length, rise } = p;
  return interiorStage({
    width: c.width,
    depth: length,
    height: c.height,
    center: [0, 0, length / 2],
    rise,
    tint: c.light,
    glow: c.gain * 0.66,
    cutaway: c.cutaway,
    sky: c.window ? "day" : "none",
    camera: [
      Math.min(0.85, c.width * 0.106),
      1.67,
      c.pitch * 0.36,
      -0.24,
      c.height * 0.43 + rise * 0.56,
      length * 0.64,
      1.11,
    ],
  });
}

/** @param c - Radius, throat depth and independently editable lamp colours.
 * @returns Entry just inside the drum. Its doorway is at z=0; the tower
 * extends along negative Z unlike a through-passage. */
export function towerStudy(c: TowerSettings): GalleryStage {
  const z = -c.throat - c.radius;
  return interiorStage({
    width: 2 * c.radius,
    depth: 2 * c.radius,
    height: c.height,
    center: [0, 0, z],
    heading: Math.PI,
    cutaway: c.cutaway,
    glow: c.glow * 0.52,
    tint: c.light,
    accent: c.starlight,
    camera: [
      -Math.min(0.72, c.doorWidth * 0.3),
      1.77,
      -c.throat - c.radius * 0.15,
      0.47,
      Math.min(2.28, 0.46 * c.height),
      z - 0.78,
      1.19,
    ],
  });
}

/** @param p - Two distinct floor datums. The camera follows the parked
 * car, so viewing the upper stop never requires walking through the shaft. */
export function liftStudy(p: LiftPlan, travel = false): GalleryStage {
  const { c, end, well } = p;
  const side = c.landing === 1 ? -1 : 1,
    y = side < 0 ? 0 : c.rise;
  return interiorStage({
    width: c.width,
    depth: end,
    height: c.height,
    center: [0, y, (side * end) / 2],
    heading: side < 0 ? 0 : Math.PI,
    cutaway: c.cutaway,
    glow: c.emission * 0.54,
    tint: c.softLight,
    accent: c.coolLight,
    // Fit the entire surveyed rail during travel, rather than looking
    // down a closed boarding corridor at a car the player cannot see.
    camera:
      travel && c.cutaway
        ? [
            -0.96 * c.rise - 6,
            c.rise * 0.66,
            0.56 * c.rise + 4,
            0,
            (c.rise + c.height) / 2,
            0,
            0.83,
          ]
        : [-side * 0.62, y + 1.62, side * (end - 0.27), 0, y + 1.56, side * well * 0.69, 1.11],
  });
}

/** @param c - Current hangar dimensions and pendant tints.
 * @returns Crew-door view from above the marked central aisle. */
export function hangarStudy(c: Controls): GalleryStage {
  return interiorStage({
    width: c.width,
    depth: c.depth,
    height: c.height,
    heading: Math.PI,
    tint: c.lamp,
    accent: c.pilot,
    glow: c.gain * 0.79,
    sky: "stars",
    cutaway: c.cutaway,
    camera: [
      0.046 * c.width,
      0.303 * c.height,
      c.depth * 0.453,
      -0.026 * c.width,
      0.27 * c.height,
      -c.depth * 0.07,
      1.17,
    ],
  });
}

/** One deck profile for small fittings. A free seat and cargo case stand on
 * their bases; a ceiling cartridge hangs *below* its attachment, so the
 * same studio key follows its housing instead of the non-solid dust cone.
 * @param width - Characteristic transverse dimension in metres.
 * @param height - Solid body height, not its optical contribution.
 * @param depth - Fore-aft length of the stock piece.
 * @param hanging - Inspect a ceiling mount from just below the diffuser.
 * @returns A bounded subject-relative view and two inspection sources. */
export function fittingStudy(
  width: number,
  height: number,
  depth: number,
  hanging = false,
): GalleryStage {
  const size = Math.max(width, height, depth),
    y = (hanging ? -0.54 : 0.48) * height;
  const stage = interiorStage({
    width: size * 3.2,
    height: size * 2,
    depth: size * 3.7,
    center: [0, y - size * 0.76, 0],
    tint: 0xffe9d1,
    glow: 1.32,
  });
  return {
    ...stage,
    profile: "deck",
    floor: hanging ? "none" : "matte",
    intensity: 1.18,
    camera: [
      size * 0.95,
      hanging ? -height * 1.33 : y + size * 0.54,
      -size * 1.71,
      0,
      y,
      0,
      hanging ? 0.77 : 0.75,
    ],
  };
}

/** @param edits - Admitted module controls, without controls from other
 * fittings. No builder IDs, filenames or preset names enter this rule.
 * @returns A lens, storage or gate view inferred from the mounting envelope. */
export function hangarFitting(edits: GalleryValues): GalleryStage {
  if (typeof edits.caseWidth === "number")
    return fittingStudy(edits.caseWidth, Number(edits.caseHeight), Number(edits.caseDepth));
  if (typeof edits.radius === "number")
    return fittingStudy(2 * edits.radius, Number(edits.drop), 2 * edits.radius, true);
  const width = Number(edits.width),
    height = Number(edits.height),
    x = width * 0.13;
  return {
    // A thin gate has no enclosed volume. Turn the shared rig sideways,
    // in front of the wings: a light placed behind the plate would do
    // nothing for the metal facing the camera.
    ...interiorStage({
      width: height,
      height,
      depth: width * 1.56,
      center: [0, -height * 0.15, -height * 0.53],
      heading: Math.PI / 2,
      glow: 1.93,
      accent: 0xfff0dc,
      tint: 0xd2e1ff,
    }),
    profile: "deck",
    floor: "none",
    sky: "stars",
    intensity: 1.53,
    camera: [x, 0.73 * height, -0.916 * width, 0, 0.3 * height, 0, 0.71],
  };
}
