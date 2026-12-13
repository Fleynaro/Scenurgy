import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { canopyFrame, cockpit } from "./cockpit";
import { hardware, socketPoint, supports } from "./hardware";
import { kind, paint, substances } from "./identity";
import { decodeEta2Parameters, type Eta2Controls } from "./parameters";
import { mid, mul, radians, sub, type Piece, type Put } from "./surfaces";
import { altitude, foilFrame, halfDepth, radiator, wing, wingStations } from "./wings";

/** Bounded Facets batches have at most three unshared vertices per
 * triangle, 24 bytes per vertex and 16-bit indices: 78 bytes/triangle. */
export const limits = [20000, 9500, 3800].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
const key = (name: string) => parseLocalId(name, "");
const aligned: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Prepared design. @returns A single authoritative occurrence
 * graph. Construction does not visit the draw callbacks. Both the preview
 * and the factory use the same graph, including each optional piece. */
export function drawing(p: Eta2Controls) {
  const pieces: Piece[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    pieces.push({ name, role, parent, centre, coat, draw, through });
  cockpit(p, put);
  for (const side of [-1, 1]) {
    wing(p, side, put);
    for (const sign of [-1, 1]) radiator(p, side, sign, put);
  }
  hardware(p, put);
  return pieces;
}
/** A public docking point is in metres relative to the floor datum. */
export interface Eta2Anchor extends LocalPose {
  /** Stable semantic identity. */ readonly id: string;
  /** Full transverse span in metres. */ readonly width: number;
  /** Full longitudinal span in metres. */ readonly depth: number;
}
/** @param overrides - Same controls as the geometry helper. @returns A deck
 * mount when supported and an astromech seat only when the cap is absent. */
export function eta2Anchors(overrides: Partial<Eta2Controls> = {}): {
  readonly berth?: Eta2Anchor;
  readonly pads: readonly Eta2Anchor[];
  readonly socket?: Eta2Anchor;
} {
  const p = decodeEta2Parameters(overrides),
    k = p.length / 5.47;
  const anchor = (id: string, v: Vec3, width: number, depth: number): Eta2Anchor => ({
    id,
    position: mul(v, k),
    rotation: aligned,
    width: width * k,
    depth: depth * k,
  });
  // Parked envelope includes both hinges. Deploying a foil beyond vertical
  // moves its free edge outboard, so increase the reserved berth accordingly.
  const span =
    2 *
    ((2.14 * p.span) / 100 +
      Math.max(
        0.055,
        (Math.max(0, -Math.cos(radians(Math.max(p.upperFoils, p.lowerFoils)))) *
          0.586 *
          p.foilWidth) /
          100 +
          0.024,
      ));
  return {
    ...(p.gear ? { berth: anchor("deck", [0, 0, 0], span, 5.47) } : {}),
    pads: p.gear
      ? supports(p).map(({ name, foot }) => anchor(name + ".shoe", foot, 0.172, 0.295))
      : [],
    ...(!p.cover ? { socket: anchor("socket", socketPoint(p), 0.478, 0.478) } : {}),
  };
}
/** @param p - Validated controls. @returns Pinned semantics, attachment
 * evidence and coarse contact volumes independent of the view distance. */
export function eta2Construction(p: Eta2Controls): AssetConstruction {
  const all = drawing(p),
    k = p.length / 5.47;
  const centres = new Map(all.map((part) => [part.name, part.centre]));
  const relative = (point: Vec3, owner?: string): Vec3 => {
    if (!owner) return mul(point, k);
    const origin = centres.get(owner);
    if (!origin) throw new Error("Unknown Eta-2 parent " + owner);
    return mul(sub(point, origin), k);
  };
  const attachments: AttachmentPort[] = [];
  if (p.gear)
    attachments.push({
      id: key("deck"),
      part: key("capsule"),
      contract: starKey("hand.deckMount"),
      version: 1,
      pose: { position: relative([0, 0, 0], "capsule"), rotation: aligned },
      tolerance: 0.002,
      required: true,
    });
  if (!p.cover)
    attachments.push({
      id: key("socket"),
      part: key("socket"),
      contract: starKey("eta2.domePort"),
      version: 1,
      pose: { position: [0, 0, 0], rotation: aligned },
      tolerance: 0.002,
      required: true,
    });
  const colliders: ColliderRecipe[] = [];
  const box = (
    part: string,
    suffix: string,
    point: Vec3,
    size: Vec3,
    rotation: LocalPose["rotation"] = aligned,
  ) => {
    colliders.push({
      id: key(part + "." + suffix),
      part: key(part),
      response: "solid",
      pose: { position: relative(point, part), rotation },
      shape: { kind: "box", size: mul(size, k) },
    });
  };
  // Preserve the central notch and the raised lid instead of sealing every
  // negative space with a single full-width vehicle blocker.
  box("capsule", "body", [0, 0.83, -1.001], [1.235, 0.87, 2.043]);
  box("cowl", "rear", [0, 1.07, -1.91], [1.054, 1.24, 0.872]);
  const hinge = canopyFrame(p),
    angle = -radians(p.canopy) / 2;
  box(
    "lid",
    "hood",
    hinge.move([0, 1.603, -0.845]),
    [0.931, 0.28, 1.49],
    [Math.sin(angle), 0, 0, Math.cos(angle)],
  );
  if (p.cover) box("socket.cover", "cap", socketPoint(p), [0.411, 0.39, 0.411]);
  const stations = wingStations(p);
  for (const side of [-1, 1]) {
    const name = side < 0 ? "port" : "starboard";
    for (let i = 1; i < stations.length; i++) {
      const [z0, x0, w0] = stations[i - 1] ?? stations[0],
        [z1, x1, w1] = stations[i] ?? stations[0];
      const z = (z0 + z1) * 0.5,
        x = (x0 + x1) * 0.5,
        w = (w0 + w1) * 0.5;
      box(
        i <= 4 ? name : name + ".tine",
        "bay" + String(i),
        [side * (x + w) * 0.5, altitude(p, z), z],
        [w - x, halfDepth(p) * 2, z1 - z0],
      );
    }
    for (const sign of [-1, 1]) {
      const pose = foilFrame(p, side, sign),
        a = (-side * sign * pose.angle) / 2;
      box(
        name + (sign === 1 ? ".upper" : ".lower"),
        "fold",
        pose.point(0.5, 0, 0),
        [pose.width, 0.038, 0.992],
        [0, 0, Math.sin(a), Math.cos(a)],
      );
    }
  }
  if (p.gear)
    for (const { name, head, foot } of supports(p)) {
      const d = sub(head, foot),
        theta = -Math.atan2(d[0], d[1]) / 2;
      box(
        name,
        "post",
        mid(head, foot),
        [0.089, Math.hypot(...d), 0.089],
        [0, 0, Math.sin(theta), Math.cos(theta)],
      );
      box(name + ".shoe", "contact", [foot[0], 0.036, foot[2]], [0.172, 0.072, 0.295]);
    }
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: mul([-2.6, 0, -2.735], k), max: mul([2.6, 3.25, 2.735], k) },
    parts: all.map((f) => ({
      id: key(f.name),
      type: kind(f.role),
      ...(f.parent ? { parent: key(f.parent) } : {}),
      pose: { position: relative(f.centre, f.parent), rotation: aligned },
    })),
    slots: all.map((f) => ({
      id: key(f.name + "." + f.coat),
      part: key(f.name),
      appearance: paint(f.coat),
      substance: starKey(substances[f.coat]),
      optical:
        f.coat === "glaze" && p.opacity < 100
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
      deviation: k * (level === 0 ? 0 : level === 1 ? 0.08 : 0.29),
      ports: attachments.map((a) => a.id),
      exactParts: all.filter((f) => f.through >= level).map((f) => key(f.name)),
    })),
  };
}
