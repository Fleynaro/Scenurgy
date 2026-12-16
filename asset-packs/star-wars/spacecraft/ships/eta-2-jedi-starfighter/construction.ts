import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { astromechAnchor, astromechBay } from "../../shared/astromech-well";
import { wellLip, retainer } from "./refit/berth";
import { actisHinge, leaf } from "./refit/foils";
import { entryPort, eyePort, seatPort, type Refinement } from "./refit/controls";
import { pilotFrame } from "./refit/pilot";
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
/** @param quality - Near instrument stock. Only the emitted facets vary.
 * @param p - Prepared design. @returns A single authoritative occurrence
 * graph. @param fit - Optional replacement fittings for Models. Construction does not visit the draw callbacks. Both the preview
 * and the factory use the same graph, including each optional piece. */
export function drawing(
  p: Eta2Controls,
  fit?: Refinement,
  quality: GalleryGeometryQuality = "standard",
) {
  const pieces: Piece[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    pieces.push({ name, role, parent, centre, coat, draw, through });
  cockpit(p, put, fit, quality);
  for (const side of [-1, 1]) {
    wing(p, side, put, !!fit);
    for (const sign of [-1, 1]) {
      if (fit) leaf(p, fit, side, sign, put);
      else radiator(p, side, sign, put);
    }
  }
  hardware(p, put, !!fit);
  if (fit?.collar) retainer(p, put);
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
/** @param p - Validated controls. @param fit - Optional Models refit. @returns Pinned semantics, attachment
 * evidence and coarse contact volumes independent of the view distance. */
export function eta2Construction(p: Eta2Controls, fit?: Refinement): AssetConstruction {
  const all = drawing(p, fit),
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
      contract: fit ? starKey("hand.deckMount") : starKey("eta2.domePort"),
      version: 1,
      pose: { position: [0, 0, 0], rotation: aligned },
      tolerance: 0.002,
      required: true,
    });
  if (fit && p.upholstery) {
    const frame = pilotFrame(fit);
    for (const [id, part, contract, point] of [
      ["pilot", "seat", seatPort, frame.seat],
      ["eye", "seat", eyePort, frame.eye],
      ["boarding", "rim", entryPort, frame.entry],
    ] as const) {
      if (id === "boarding" && p.canopy < 62) continue;
      attachments.push({
        id: key(id),
        part: key(part),
        contract,
        version: 1,
        pose: { position: relative(point, part), rotation: aligned },
        tolerance: 0.002,
        required: false,
      });
    }
  }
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
  const lip = wellLip(p),
    floor = astromechAnchor(lip, 1),
    { halfWidth: wBay, halfLength: lBay, depth } = astromechBay;
  if (fit) {
    box("well", "floor", [0, 0.61, -0.902], [0.816, 0.048, 1.223]);
    if (p.upholstery)
      box("seat", "cushion", sub(pilotFrame(fit).seat, [0, 0.051, 0]), [0.467, 0.102, 0.487]);
    box("socket", "floor", sub(floor, [0, 0.022, 0]), [2 * wBay + 0.04, 0.044, 2 * lBay + 0.04]);
    for (const k of [-1, 1]) {
      const id = k < 0 ? "left" : "right";
      box("well", id, [k * 0.446, 0.811, -0.926], [0.112, 0.396, 1.144]);
      box(
        "socket.shell",
        id,
        [lip[0] + k * (wBay + 0.01), lip[1] - depth / 2, lip[2]],
        [0.02, depth, 2 * lBay],
      );
      box(
        "socket.shell",
        k < 0 ? "aft" : "fore",
        [lip[0], lip[1] - depth / 2, lip[2] + k * (lBay + 0.01)],
        [2 * wBay + 0.04, depth, 0.02],
      );
    }
    if (p.cover) box("socket.cover", "shutter", lip, [2 * wBay + 0.008, 0.026, 2 * lBay + 0.008]);
  } else box("capsule", "body", [0, 0.83, -1.001], [1.235, 0.87, 2.043]);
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
  if (!fit && p.cover) box("socket.cover", "cap", socketPoint(p), [0.411, 0.39, 0.411]);
  const stations = wingStations(p, !!fit);
  for (const side of [-1, 1]) {
    const name = side < 0 ? "port" : "starboard";
    for (let i = 1; i < stations.length; i++) {
      const [z0, x0, w0] = stations[i - 1] ?? stations[0],
        [z1, x1, w1] = stations[i] ?? stations[0];
      const z = (z0 + z1) * 0.5,
        x = (x0 + x1) * 0.5,
        w = (w0 + w1) * 0.5;
      // Reserve the same through-hole in contact proxies as in the skin.
      // Retain the fore & aft bridges, not just the two side rails.
      if (fit && side < 0 === p.portSocket && z0 < lip[2] + lBay && z1 > lip[2] - lBay) {
        const segment = (suffix: string, a: number, b: number, u: number, v: number) => {
          if (b - a < 0.0001 || v - u < 0.0001) return;
          box(
            name,
            "bay" + String(i) + "." + suffix,
            [(side * (a + b)) / 2, altitude(p, (u + v) / 2), (u + v) / 2],
            [b - a, 2 * halfDepth(p), v - u],
          );
        };
        const a = Math.max(z0, lip[2] - lBay),
          b = Math.min(z1, lip[2] + lBay);
        segment("in", x, Math.abs(lip[0]) - wBay, a, b);
        segment("out", Math.abs(lip[0]) + wBay, w, a, b);
        segment("rear", x, w, z0, a);
        segment("fore", x, w, b, z1);
        continue;
      }
      box(
        i <= 4 ? name : name + ".tine",
        "bay" + String(i),
        [side * (x + w) * 0.5, altitude(p, z), z],
        [w - x, halfDepth(p) * 2, z1 - z0],
      );
    }
    for (const sign of [-1, 1]) {
      if (fit) {
        const pose = actisHinge(p, side, sign),
          a = (-side * sign * pose.angle) / 2,
          b = pose.pitch / 2,
          sa = Math.sin(a),
          ca = Math.cos(a),
          sb = Math.sin(b),
          cb = Math.cos(b);
        // Pitch about local X after rotating the chord about Z.
        box(
          name + (sign === 1 ? ".upper" : ".lower"),
          "fold",
          pose.point(0.5, -0.0225, 0),
          [pose.width, 0.046, 1.125],
          [sb * ca, -sb * sa, cb * sa, cb * ca],
        );
        continue;
      }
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
    // Inspection refit's wider shoulders must still admit maximum-span
    // leaves over-centre; the historical v1 envelope is byte-for-byte unchanged.
    bounds: {
      min: mul([fit ? -2.87 : -2.6, 0, -2.735], k),
      max: mul([fit ? 2.87 : 2.6, 3.25, 2.735], k),
    },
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
