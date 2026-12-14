import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  GalleryGeometryQuality,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, radians, sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { kind, paint, substances, pilotPort, eyePort } from "./identity";
import { decodeXWingParameters, type XWingControls } from "./parameters";
import { cabin, frame, supports } from "./frames";
import { airfoil, engine } from "./foils";
import { airframe } from "./hull";
import { cockpit } from "./cockpit";
import { undercarriage } from "./gear";
import { sides, scale, type Piece, type Put } from "./surfaces";

/** 24-byte position/normal records plus 16-bit indices, at most three
 * unshared vertices per triangle. The semantic ranges are validated too. */
export const limits = [24000, 10000, 4400].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
const key = (s: string) => parseLocalId(s, "");
const identity: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Admitted controls. @param quality - Near cockpit tessellation only. @returns Stable occurrences and lazy
 * fabrication functions. Only emit() writes buffers and only at one LOD. */
export function drawing(p: XWingControls, quality: GalleryGeometryQuality = "standard") {
  const f = frame(p),
    parts: Piece[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    parts.push({ name, role, parent, centre, coat, draw, through });
  airframe(p, f, put);
  cockpit(p, f, put, quality);
  for (const side of sides)
    for (const bank of sides) {
      const wing = f.foil(side, bank);
      airfoil(p, f, wing, put);
      engine(p, wing, put);
    }
  if (p.gear) undercarriage(f, put);
  return parts;
}
/** @param patch - Sparse assignment. @returns Unparented metre anchors:
 * the eye faces +Z, regardless of whether the inspection lid is raised. */
export function xWingAnchors(patch: Partial<XWingControls> = {}) {
  const p = decodeXWingParameters(patch),
    f = frame(p),
    k = scale(p),
    { seat, eye } = cabin(p, f);
  const pose = (point: Vec3) => ({ position: mul(point, k), rotation: identity });
  return {
    ...(p.interior ? { seat: pose(seat), eye: pose(eye) } : {}),
    ...(p.gear ? { deck: pose([0, 0, 0]) } : {}),
    lip: pose(f.bay.lip),
    astromech: pose(f.bay.floor),
    pads: p.gear
      ? supports(f).map(({ name, foot }) => ({ id: name + ".shoe", ...pose(foot) }))
      : [],
  };
}
/** @param p - Bounded drawing. @returns One LOD-invariant semantic graph,
 * optical partition and approximate kinematic contact recipe. Neither view
 * distance nor render quality can relocate an eye, hinge or contact foot. */
export function xWingConstruction(p: XWingControls): AssetConstruction {
  const all = drawing(p),
    f = frame(p),
    k = scale(p),
    { point } = f;
  const origins = new Map(all.map((part) => [part.name, part.centre]));
  const relative = (v: Vec3, parent?: string) => {
    if (!parent) return mul(v, k);
    const base = origins.get(parent);
    if (!base) throw Error("Missing T-65 attachment owner " + parent);
    return mul(sub(v, base), k);
  };
  const attachments: AttachmentPort[] = [];
  const port = (part: string, id: string, v: Vec3, contract: AttachmentPort["contract"]) =>
    attachments.push({
      id: key(id),
      part: key(part),
      pose: { position: relative(v, part), rotation: identity },
      contract,
      version: 1,
      tolerance: 0.002,
      required: true,
    });
  const lid = cabin(p, f);
  if (p.gear) port("body", "deck", [0, 0, 0], starKey("hand.deckMount"));
  if (p.interior) {
    port("pilot", "seat", lid.seat, pilotPort);
    port("pilot", "eye", lid.eye, eyePort);
  }
  port("socket", "astromech", f.bay.floor, starKey("hand.deckMount"));
  const colliders: ColliderRecipe[] = [];
  const box = (
    part: string,
    suffix: string,
    centre: Vec3,
    extent: Vec3,
    rotation: LocalPose["rotation"] = identity,
  ) =>
    colliders.push({
      id: key(part + "." + suffix),
      part: key(part),
      pose: { position: relative(centre, part), rotation },
      response: "solid",
      shape: { kind: "box", size: mul(extent, k) },
    });
  // Split the central solid around the bath. There is no full-height cube
  // occupying the volume reserved for an occupant when the lid is raised.
  // Do not let the former solid aft proxy cut through a mounted droid.
  // Place the floor contact exactly at the berth anchor with four returns.
  const { aft, fore, half, floor } = f.bay;
  box("body", "aft", point(0, 0, (-4.44 + aft) / 2), [1.72, 1.59, aft + 4.44]);
  box("body", "bulkhead", point(0, 0, (fore - 0.81) / 2), [1.72, 1.59, -0.81 - fore]);
  const depth = floor[1] - f.h + 0.795;
  box("socket", "base", add(floor, [0, -depth / 2, 0]), [half * 2, depth, fore - aft]);
  for (const side of sides)
    box(
      "socket",
      side < 0 ? "port" : "starboard",
      point((side * (0.86 + half)) / 2, 0, (fore + aft) / 2),
      [0.86 - half, 1.59, fore - aft],
    );
  box("body", "keel", point(0, -0.46, 0.19), [1.39, 0.125, 2.0]);
  box("body", "neck", point(0, -0.055, 2.182), [1.25, 0.851, 2.0]);
  box("nose", "fore", point(0, -p.noseDrop * 0.68, 4.581), [
    (0.762 * p.noseWidth) / 100,
    0.569,
    2.8,
  ]);
  for (const side of sides) {
    box("body", side < 0 ? "left" : "right", point(side * 0.641, 0.02, 0.19), [0.17, 0.914, 1.98]);
    for (const bank of sides) {
      const wing = f.foil(side, bank),
        a = wing.roll * 0.5;
      box(
        wing.id,
        "plane",
        wing.at(f.reach * 0.5, 0.081, -2.8 - p.sweep * 0.5),
        [f.reach, 0.125, 2.03],
        [0, 0, Math.sin(a), Math.cos(a)],
      );
      box(wing.id + ".pod", "drive", wing.pod(-2.338), [f.radius * 1.66, f.radius * 1.66, 2.44]);
      box(wing.id + ".pod.rear", "tail", wing.pod(-4.87), [f.radius, f.radius, 2.7]);
      box(wing.id + ".tip", "outer", wing.end(-3.03), [0.25, 0.25, 2.16]);
    }
  }
  const theta = -radians(p.canopy) * 0.5;
  box(
    "canopy",
    "roof",
    lid.move(point(0, 1.14, -0.554)),
    [0.813, 0.052, 0.926],
    [Math.sin(theta), 0, 0, Math.cos(theta)],
  );
  const slope = theta + Math.atan2(0.66, 1.268) / 2;
  box(
    "canopy.front",
    "pane",
    lid.move(point(0, 0.81, 0.546)),
    [0.925, 0.026, Math.hypot(0.66, 1.268)],
    [Math.sin(slope), 0, 0, Math.cos(slope)],
  );
  if (p.gear)
    for (const { head, foot, name } of supports(f)) {
      const start = add(foot, [0, 0.106, 0]),
        d = sub(head, start),
        a = Math.atan2(d[2], d[1]) / 2;
      box(
        name,
        "post",
        mid(head, start),
        [0.084, Math.hypot(...d), 0.084],
        [Math.sin(a), 0, 0, Math.cos(a)],
      );
      box(name + ".shoe", "base", add(foot, [0, 0.054, 0]), [0.31, 0.108, 0.524]);
    }
  const halfSpan = p.span * 0.5 + 0.24;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: mul([-halfSpan, 0, -6.25], k), max: mul([halfSpan, f.h + 3.49, 6.25], k) },
    parts: all.map((o) => ({
      id: key(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: key(o.parent) } : {}),
      pose: { position: relative(o.centre, o.parent), rotation: identity },
    })),
    slots: all.map((o) => ({
      id: key(o.name + "." + o.coat),
      part: key(o.name),
      appearance: paint(o.coat),
      substance: starKey(substances[o.coat]),
      optical:
        o.coat === "glass"
          ? { kind: "transmissive", transmittance: 1 - p.opacity / 100 }
          : { kind: "opaque" },
    })),
    attachments,
    colliders,
    body: { kind: "kinematic" },
    supports: [],
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: k * (level === 0 ? 0 : level === 1 ? 0.081 : 0.57),
      ports: attachments.map((a) => a.id),
      exactParts: all.filter((o) => o.through >= level).map((o) => key(o.name)),
    })),
  };
}
