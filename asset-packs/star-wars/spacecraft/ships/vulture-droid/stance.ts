import type { Vec3 } from "@scenurgy/contracts";
import { galleryArticulation, type GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { X } from "../../../shared/deck-vehicle/skin";
import type { VultureDroidControls as Params } from "./parameters";

/** The user-supplied side view places the bearing behind the wing midpoint:
 * long lower shins and much shorter spurs above the raised head. These are
 * art proportions, not documented dimensions of the fictional vehicle.
 * @param p - Checked recipe in unscaled metres.
 * @returns Common hinge and toe datums shared with the shell loft. */
export function bearings(p: Params) {
  const h = p.height / 2;
  return {
    y: p.standHeight + h,
    z: -0.135 * p.length,
    // The narrower inner tine reaches the floor first. The outer armour
    // ends at the same longitudinal station, but farther off the seam.
    toe: h * p.cleft * p.taper * 0.52,
    // A raised display post is a separate fixture. The legs need to
    // straddle its full width even on a short, heavily customised airframe.
    inset: p.standHeight > 0 ? p.lobeWidth * 0.55 + p.padWidth * 0.156 : p.lobeWidth * 0.13,
  };
}

/** A raked, nested lift rather than a stretching neck. Both mast collars,
 * the shell and its emissive inlays share this line in the local YZ plane.
 * @param p - Checked nominal dimensions.
 * @param rise - Translation from the wing plane, in metres.
 * @returns Centre of the section, before the whole chassis rises. */
export function mastPoint(p: Params, rise: number): Vec3 {
  return [0, bearings(p).y + rise, p.headShift + rise * 0.38];
}

/** @param p - Checked standalone dimensions in metres. Scale applies once
 * to translations and hinge origins, never to angles or unit hinge axes.
 * @returns One reversible actuator. Its phases are ordered so the SDK can
 * certify the full swept stroke, not only a set of convenient stills. */
function actuator(p: Params): GalleryJoint {
  const { y, z, toe, inset } = bearings(p);
  const run = p.length / 2 - z;
  const splay = (Math.PI * p.legSpread) / 180;
  // During the hinge phase a point lies inside a disk of radius
  // hypot(run, half-height). Leave 4 cm clear when the rear blade passes
  // vertical, including the thickest allowed lacquered cap.
  const clear = Math.max(y + 0.04, Math.hypot(run, p.height / 2) + 0.04);
  // In the standing pose the upper and lower tines point down at
  // pi/2 ± splay. Their opposite Y offsets cancel the sign of cos(theta).
  // This is the exact distance from bearing centre to the lowest vertex.
  const rest = run * Math.cos(splay) - toe * Math.sin(splay);
  const scale = ([a, b, c]: Vec3): Vec3 => [a * p.scale, b * p.scale, c * p.scale];
  const motions: GalleryJoint["motions"][number][] = [];
  const fixed: string[] = [];

  // The two halves must pass one another *along* the axle before crossing
  // in profile. The short inboard stroke clears the foil; one shell-width
  // plus 4% air on the outer sleeve separates even square-crowned sections.
  const lift = (root: string, across = 0) => {
    motions.push({
      root,
      kind: "translate",
      delta: scale([across, clear - y, -z]),
      phase: [0, 0.3],
    });
  };
  const lower = (root: string) => {
    motions.push({ root, kind: "translate", delta: scale([0, rest - clear, 0]), phase: [0.85, 1] });
  };
  lift("vulture");
  lower("vulture");
  for (const side of [-1, 1]) {
    const hub = side < 0 ? "vulture.port" : "vulture.starboard";
    if (p.standHeight > 0) fixed.push(hub + ".pad");
    for (const k of [-1, 1]) {
      const root = hub + (k > 0 ? ".upper" : ".lower");
      const offset = side * (inset + (k > 0 ? 1.04 * p.lobeWidth : 0));
      lift(root, offset);
      motions.push({
        root,
        kind: "hinge",
        axis: X,
        pivot: scale([0, clear, 0]),
        radians: Math.PI / 2 - k * splay,
        phase: [0.3, 0.85],
      });
      lower(root);
    }
  }
  // Three concentric rails travel in thirds. Counterparts share the same
  // sleeve geometry at all LODs, so there is no visual gap in mid-stroke.
  const rise = p.neckLift * p.height;
  for (const [id, f] of [
    ["mast.middle", 1 / 3],
    ["mast.inner", 2 / 3],
    ["dome", 1],
  ] as const) {
    const root = "vulture." + id;
    lift(root);
    motions.push({
      root,
      kind: "translate",
      delta: scale([0, rise * f, rise * f * 0.38]),
      phase: [0.32, 0.69],
    });
    if (id === "dome") {
      // Pitch about the head's own centre, not the skin of the airfoil.
      const pivot = scale([0, clear + 0.184 * p.height + rise, p.headShift - z + 0.38 * rise]);
      motions.push({
        root,
        kind: "hinge",
        axis: X,
        pivot,
        radians: (Math.PI * p.headNod) / 180,
        phase: [0.69, 0.85],
      });
    }
    lower(root);
  }
  return {
    id: "stance",
    label: "Wing transformation",
    endpointLabels: ["Flight", "Standing"],
    initial: 0,
    durationTicks: 144,
    fixed,
    motions,
  };
}

/** @param model - The actual standalone draw and its unmodified deck survey.
 * @param p - Admitted card dimensions; no deriving motion from a preset.
 * @returns A retained Models mechanism. Mounted scenery and static contact
 * are still in their authored horizontal rest pose, without a duplicate rig. */
export function withStance(model: Awaited<ReturnType<typeof fabricate>>, p: Params) {
  const joint = galleryArticulation([actuator(p)]);
  joint.capture(model.construction);
  // Looking from slightly above at the nose must fit both the deck pose
  // and the tall crossed tips. The deck itself is still at the bind datum.
  const radius = Math.max(p.length, p.span, p.standHeight + p.height) * p.scale;
  const h = Math.max(0.38 * p.length, p.standHeight + p.height / 2) * p.scale;
  const stage: GalleryStage = {
    profile: "deck",
    floor: "panel",
    camera: [-radius * 1.01, h + radius * 0.65, radius * 1.45, 0, h, 0, 0.78],
  };
  return { ...joint.publish(model), stage };
}
