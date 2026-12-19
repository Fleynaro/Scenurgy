import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Assembly } from "../construction/assembly";
import { add, sample, type V } from "../construction/frame";
import { type Values } from "../construction/inputs";
import { industrialControls, swingControl } from "./controls";
import { layout } from "./layout";

export type IndustrialFence = Values<typeof industrialControls>;

/** Real overlaps in metres, not surface decals. One form is drawn at the
 * front (+Z of each local bay); the same physical stock can be cast on both faces. */
const embed = 0.004;
const draft = 0.69; // Most of the relief remains in the Mid face; see castPanelMould().

/** Draw the post from its surveyed foot upward, never tilt the gravity axis.
 * @param w - Native analytical assembly. @param p - Admitted fixture controls.
 * @param id - Stable post address. @param foot - Actual local ground datum.
 * @param angle - Bay axis heading from +X, in radians. */
function pier(w: Assembly, p: IndustrialFence, id: string, foot: V, angle: number) {
  const at = (height: number) => add(foot, [0, height, 0]);
  const width = p.post;
  const shoe = Math.min(0.14, p.height * 0.08);
  w.foot(id, foot);
  w.datum(id, at(p.height), angle);
  w.box(id, "post", "shaft", "concrete", at(p.height / 2),
    [width, p.height, width], { angle, square: true });
  // 22% wider seating hides the cast socket without lifting the shaft.
  w.box(id, "base", "socket", "concrete", at(shoe / 2),
    [width * 1.22, shoe, width * 1.22], { angle, square: true });
  if (p.capRise > 0)
    w.box(id, "cap", "shed", "concrete", at(p.height + p.capRise / 2),
      [width * 1.13, p.capRise, width * 1.13], { angle, taper: 0.88, square: true });
}

/** The relief is a closed truncated pyramid, cast into the already-solid slab.
 * @param w - Native assembly. @param p - Colour and mould dimensions.
 * @param group - Invariant indexed panel address. @param face - +1 outside, -1 inside.
 * @param x - Horizontal mould cell centre; @param y - height at that station.
 * @param sizeX - Cell pitch along the run; @param sizeY - Vertical cell pitch.
 * @param id - Grid address, independently of LOD and triangle order.
 * @param point - Sheared local bay frame, as used by the monolithic backing slab.
 * @param grade - Actual rise over horizontal length, not a global terrain estimate. */
export function castPanelMould(
  w: Assembly, p: Pick<IndustrialFence, "panelThickness" | "panelRelief" | "seed">, group: string, face: number, x: number, y: number,
  sizeX: number, sizeY: number, id: string, point: (x: number, y: number, n: number) => V,
  grade: number,
) {
  // Sweep axes around an outward normal are vertical and along the run.
  // Allow mould release between two adjoining pieces (including a sloped
  // bay) by covering only 94% of the cell horizontally and paying for the
  // grade's maximum vertical drift in the mould's height.
  const spanX = sizeX * 0.94;
  const spanY = Math.max(sizeY * 0.5, sizeY * 0.96 - Math.abs(grade) * spanX);
  const base = p.panelThickness / 2;
  // Slight mould tolerance varies the projection, not the immutable grid
  // datum, paint or support. Clamp variation to 11% of requested relief.
  const depth = p.panelRelief * (0.89 + sample(p.seed, group + "." + id) * 0.11);
  const crown = base + depth * draft;
  const row = (n: number) => point(x, y, face * n);
  const prefix = (face > 0 ? "outside." : "inside.") + id;
  const taper = 0.31; // Narrow truncated ridge creates four readable lighting facets.
  w.rod(group, "relief", prefix, "concrete", row(base - embed), row(crown),
    [spanY / 2, spanX / 2], { taper, last: 1, square: true, solid: false }, false);
  // Near keeps the shallower crown. It is smaller than the already solid
  // Mid frustum, sunk into it, not a wafer hovering over the cast pattern.
  w.rod(group, "relief", prefix + ".crest", "concrete", row(crown - embed), row(base + depth),
    [spanY * taper * 0.49, spanX * taper * 0.49], { taper: 0.55, last: 0, square: true, solid: false }, false);
}

/** @param w - Fixture assembly. @param p - Bounded cast-panel controls.
 * @param a - First surveyed post foot; @param b - next foot; @param i - panel station.
 * Continuous backing remains full height at all LODs; only clamped mould relief is omitted. */
function slab(w: Assembly, p: IndustrialFence, a: V, b: V, i: number) {
  const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const angle = Math.atan2(b[2] - a[2], b[0] - a[0]);
  const grade = (b[1] - a[1]) / span;
  const tangent: V = [Math.cos(angle), grade, Math.sin(angle)];
  const outward: V = [-Math.sin(angle), 0, Math.cos(angle)];
  // Start 41% of a post width along the run: the cast tongue embeds
  // 9% into each rectangular post. This is still true for all LODs.
  const recess = p.post * 0.41, width = span - 2 * recess;
  const o = add(a, tangent, recess);
  const point = (x: number, y: number, normal: number) =>
    add(add(add(o, tangent, x), [0, y, 0]), outward, normal);
  const id = "panel." + String(i);
  const dense = p.panelThickness;
  const height = p.height - 0.034; // Thin top clearance below adjacent shoulders.
  w.box(id, "panel", "body", "concrete", point(width / 2, height / 2, 0),
    [width, height, dense], { angle, grade, square: true });

  // Casting's plain plinth and coping project 9 mm beyond each face.
  // Their margins leave the pattern high enough to read above a grass verge.
  const plinth = height * 0.117, lintel = height * 0.063;
  const rim = Math.min(0.084, width * 0.053);
  for (const [part, y, m] of [
    ["plinth", plinth / 2, plinth], ["lintel", height - lintel / 2, lintel],
  ] as const)
    w.box(id, "coping", part, "concrete", point(width / 2, y, 0),
      [width, m, dense + 0.018], { angle, grade, square: true, solid: false });

  for (const sign of [-1, 1]) {
    w.box(id, "collar", sign < 0 ? "return.left" : "return.right", "concrete",
      point(sign < 0 ? rim / 2 : width - rim / 2, height / 2, 0),
      [rim, height - plinth - lintel, dense + 0.014], { angle, grade, square: true, last: 1, solid: false });
  }
  // A shallow exposed drip under the coping survives only at arm's
  // length. It overlaps the cast edge rather than floating on top.
  w.box(id, "cap", "drip", "concrete",
    point(width / 2, height - lintel + 0.014, dense / 2 + 0.008),
    [width - 2 * rim, 0.021, 0.016], { angle, grade, taper: 0.58, square: true, last: 0, solid: false });
  if (p.panelPattern !== "precast-rhombus" || p.panelRelief === 0) return;
  const dx = (width - 2 * rim) / p.panelColumns;
  const dy = (height - plinth - lintel) / p.panelRows;
  for (let r = 0; r < p.panelRows; r++) for (let c = 0; c < p.panelColumns; c++) {
    for (const side of p.reverseRelief ? [1, -1] : [1])
      castPanelMould(w, p, id, side, rim + (c + 0.5) * dx, plinth + (r + 0.5) * dy,
        dx, dy, String(r) + "." + String(c), point, grade);
  }
}

/** A bounded line of complete solid panels; old styles retain their own mesher.
 * @param w - Assembly of native solid stock. @param p - Modern cast recipe.
 * @param gated - Reuse the existing real gate instead of filling its surveyed bay. */
export function castFence(w: Assembly, p: IndustrialFence, gated: (a: V, b: V, i: number) => void) {
  const points = layout(p.survey, p.bays, p.pitch, p.rise, p.corner);
  const gate = p.gate ? Math.round(p.gateAt * (points.length - 2)) : -1;
  for (const [i, foot] of points.entries()) {
    const next = points[i + 1], prior = points[i - 1];
    // Orient a real post with the outgoing bay, or the previous one at the end.
    const a = next ? foot : prior, b = next ?? foot;
    const angle = a ? Math.atan2(b[2] - a[2], b[0] - a[0]) : 0;
    pier(w, p, "pier." + String(i), foot, angle);
    if (next) {
      if (i === gate) gated(foot, next, i);
      else slab(w, p, foot, next, i);
    }
    if (!prior) w.datum("start", foot, angle + Math.PI);
    if (!next) w.datum("end", foot, angle);
  }
}

/** Offsets for a dedicated opening, measured from the broadest pier shoes.
 * @param p - Admitted clear opening and gate type.
 * @returns Pier separation, leaf width and the paired (or single) hinge sides. */
function portal(p: IndustrialFence) {
  const vehicle = p.gatewayMode === "vehicle";
  const width = p.gatewayWidth || (vehicle ? 7.6 : 1.7);
  if (vehicle ? width < 4.05 : width < 0.9 || width > 2.8)
    throw RangeError("Use a physical vehicle or separate pedestrian clear span");
  const axis = width / 2 + p.post * 0.61; // Broadest post edge falls outside the opening.
  return {
    axis, width, hinges: vehicle ? [-1, 1] as const : [-1] as const,
    leaf: (vehicle ? width / 2 : width) - 0.07, // hinge clearance plus closing lap
  };
}

/** Independent two-leaf vehicle gate or single pedestrian wicket with no
 * middle post, plinth, cross-axis soils or invisible collider in the gap.
 * Geometry at 90° points into negative local Z (yard), away from the public road.
 * @param w - Portal stock assembly. @param p - Admitted hinges and clearance. */
export function castGateway(w: Assembly, p: IndustrialFence) {
  const {axis, width, hinges, leaf} = portal(p);
  for (const side of [-1, 1] as const)
    pier(w, p, side < 0 ? "pier.left" : "pier.right", [axis * side, 0, 0], 0);
  w.datum("start", [-axis, 0, 0], Math.PI);
  w.datum("end", [axis, 0, 0]);
  const angle = (p.opening * Math.PI) / 180;
  // Gate hinges attach to the inner face of the main post, not its wider shoe.
  for (const hand of hinges) {
    const label = hand < 0 ? "left" : "right", key = "gateway." + label;
    const hinge: V = [hand * (width / 2 + 0.022), 0, 0];
    const x = -hand * Math.cos(angle), z = -Math.sin(angle);
    const angleLeaf = Math.atan2(z, x);
    const face = (span: number, height: number) => add(hinge, [x * span, height, z * span]);
    const rail = 0.06, sole = 0.125, head = p.height - 0.082, h = head - sole;
    for (const station of [rail / 2, leaf - rail / 2])
      w.box(key, "stile", station < 1 ? "hinge" : "latch", "metal",
        face(station, sole + h / 2), [rail, h, rail], { angle: angleLeaf, square: true });
    for (const d of [0, 1]) {
      const y = d ? head - rail / 2 : sole + rail / 2;
      w.box(key, "rail", d ? "top" : "bottom", "metal", face(leaf / 2, y),
        [leaf, rail, rail], { angle: angleLeaf, square: true });
      w.rod("gateway.post." + label, "hinge", String(d), "trim",
        add(hinge, [0, y - 0.042, 0]), add(hinge, [0, y + 0.042, 0]), 0.024);
    }
    // A real welded infill inside the moving perimeter, not textured bars.
    const count = Math.max(2, Math.ceil(leaf / 0.18) - 1);
    for (let j = 1; j <= count; j++)
      w.box(key, "picket", String(j), "metal", face(j / (count + 1) * leaf, sole + h / 2),
        [0.022, h - rail, 0.032], { angle: angleLeaf, square: true });
    // Far retains the frame and pickets. Mid keeps the diagonal tension
    // member and Near also describes the bolt housing and pull handle.
    w.rod(key, "brace", "tension", "metal",
      face(0.13, sole + 0.15), face(leaf - 0.13, head - 0.15),
      [0.021, 0.02], { last: 1, square: true, solid: false }, false);
    w.box(key, "handle", "pull", "trim", face(leaf - 0.12, sole + h * 0.49),
      [0.114, 0.12, 0.08], { angle: angleLeaf, square: true, last: 0, solid: false });
    w.datum("swing." + label, hinge);
  }
}

/** Join the actual gate geometry to one control per free leaf.
 * @param p - Initial open pose. @param shape - Actual native datum attachments.
 * @returns No fake gate in a solid panel. Two independently movable vehicle leaves. */
export function castGatewayJoints(p: IndustrialFence, shape: AssetConstruction): readonly GalleryJoint[] {
  return portal(p).hinges.flatMap((hand) => {
    const label = hand < 0 ? "left" : "right";
    const pivot = shape.attachments.find((a) => a.id === "mount.swing." + label)?.pose.position;
    return pivot ? [{ path: ["gateway." + label], id: swingControl,
      label: label + " gate leaf (center is closed)", initial: (p.opening + 95) / 190,
      durationTicks: 100, motions: [{
        root: "assembly.gateway." + label, kind: "hinge", pivot,
        axis: [0, -hand, 0], radians: 190 * Math.PI / 180,
      }],
    }] : [];
  });
}
