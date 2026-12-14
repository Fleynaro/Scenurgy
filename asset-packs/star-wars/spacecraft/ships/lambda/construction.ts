import type {
  AssetConstruction,
  AttachmentPort,
  GalleryGeometryQuality,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { kind, paint, substances, ports } from "./identity";
import { decodeLambdaParameters, type LambdaControls as Controls } from "./parameters";
import { Drawing, floor, sill, frame, sub } from "./surfaces";
import { exterior } from "./exterior";
import { foils } from "./foils";
import { boarding, saloon, cockpit } from "./interior";
/** Three independent vertices plus uint16 indices cost at most 78 bytes per triangle. */
export const limits = [36000, 17500, 5400].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
/** @param p - Common controls. @returns One continuous airframe, not two scenes. */
export function drawing(p: Controls, quality: GalleryGeometryQuality = "standard") {
  const d = new Drawing(p);
  exterior(d);
  foils(d);
  boarding(d);
  if (p.interior) {
    saloon(d);
    cockpit(d, quality);
  }
  return d;
}
const id = (v: string) => parseLocalId(v, "");
const rotation = (a: number): LocalPose["rotation"] => [
  a === 0 ? 0 : Math.sin(a / 2),
  0,
  0,
  Math.cos(a / 2),
];
/** @param p - Controls. @returns Physical reservations. No boarding foot until grounded. */
function anchors(p: Controls) {
  const f = frame(p);
  const a = (part: string, v: Vec3) => ({ part, v });
  return {
    left: a("port.hub", f.pivot(-1)),
    right: a("starboard.hub", f.pivot(1)),
    ...(p.gear && p.fold >= 60
      ? {
          deck: a("body", [0, 0, 0]),
          ...(p.ramp === 100 ? { foot: a("apron", f.ramp(0, 1)) } : {}),
        }
      : {}),
    threshold: a("apron", [0, floor, sill]),
    ...(p.interior
      ? {
          hold: a("salon", [0, floor, -4.5]),
          hatch: a("service", [0, floor, -1.23]),
          seat: a("pilot", f.seat(-1)),
          eye: a("pilot", f.eye),
          copilot: a("copilot", f.seat(1)),
        }
      : {}),
  };
}
/** @param patch - Overrides. @returns Human and hinge locators; the sill is NOT a boarding permit. */
export function lambdaAnchors(patch: Partial<Controls> = {}) {
  const a = anchors(decodeLambdaParameters(patch));
  return {
    threshold: a.threshold.v,
    left: a.left.v,
    right: a.right.v,
    deck: a.deck?.v,
    foot: a.foot?.v,
    hold: a.hold?.v,
    seat: a.seat?.v,
    eye: a.eye?.v,
    copilot: a.copilot?.v,
    hatch: a.hatch?.v,
  };
}
/** @param p - Admitted recipe. @returns Kinematic assembly with parent-relative translations. */
export function lambdaConstruction(p: Controls): AssetConstruction {
  const { pieces, contacts } = drawing(p);
  const origins = new Map(pieces.map((o) => [o.name, o.centre]));
  const local = (v: Vec3, parent?: string, pitch = 0): LocalPose => {
    if (!parent) return { position: v, rotation: rotation(0) };
    const base = origins.get(parent);
    if (!base) throw Error("Missing Lambda parent " + parent);
    return { position: sub(v, base), rotation: rotation(pitch) };
  };
  const attachments: AttachmentPort[] = Object.entries(anchors(p)).map(([key, a]) => ({
    id: id(key),
    part: id(a.part),
    contract: ports[key as keyof typeof ports],
    pose: local(a.v, a.part),
    version: 1,
    tolerance: 0.002,
    required: true,
  }));
  // Bounds cover the 15 m blade, 3.28 m elbow and hub through all tilt angles.
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-25, -16, -14], max: [25, 25, 14] },
    parts: pieces.map((o) => ({
      id: id(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: id(o.parent) } : {}),
      pose: local(o.centre, o.parent),
    })),
    slots: pieces.map((o) => ({
      id: id(o.name + "." + o.coat),
      part: id(o.name),
      appearance: paint(o.coat),
      substance: starKey(substances[o.coat]),
      optical:
        o.coat === "glass"
          ? { kind: "transmissive", transmittance: 1 - p.opacity / 100 }
          : { kind: "opaque" },
    })),
    attachments,
    body: { kind: "kinematic" },
    supports: [],
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    colliders: contacts.map((c) => ({
      id: id(c.part + "." + c.name),
      part: id(c.part),
      shape: { kind: "box", size: c.size },
      response: "solid",
      pose: c.roll
        ? {
            ...local(c.centre, c.part),
            rotation: [0, 0, Math.sin(c.roll / 2), Math.cos(c.roll / 2)] as const,
          }
        : local(c.centre, c.part, c.pitch),
    })),
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: level === 0 ? 0 : level === 1 ? 0.19 : 1.8,
      ports: attachments.map((a) => a.id),
      exactParts: pieces.filter((o) => o.through >= level).map((o) => id(o.name)),
    })),
  };
}
