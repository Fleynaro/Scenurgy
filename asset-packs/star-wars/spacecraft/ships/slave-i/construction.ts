import type { AssetConstruction, AttachmentPort, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { kind, paint, substances, ports } from "./identity";
import { decodeFiresprayParameters, type FiresprayControls as Controls } from "./parameters";
import { Drawing, deck, floor, frame, sill, well, sub } from "./surfaces";
import { shell } from "./shell";
import { machinery } from "./machinery";
import { boarding, accommodation } from "./interior";
import { cockpit } from "./cockpit";
/** Up to 3 independent position/normal records and 3 uint16 indices per triangle. */
export const limits = [26000, 15000, 4900].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
/** @param p - Complete controls. @returns One immutable assignment, many
 * surface owners, no separately translated "interior" preview scene. */
export function drawing(p: Controls) {
  const d = new Drawing(p);
  shell(d);
  machinery(d);
  boarding(d);
  if (p.interior) {
    accommodation(d);
    cockpit(d);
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
/** @param p - Controls. @returns Parked-space mounts. The hatch and ladder
 * are locators, NOT authorization to board with a closed door or in flight. */
function anchors(p: Controls) {
  const f = frame(p);
  const a = (part: string, v: Vec3, pitch = 0) => ({ part, v, pitch });
  return {
    ...(p.gear ? { deck: a("body", [0, 0, 0]), foot: a("ramp", f.ramp(0, 1)) } : {}),
    threshold: a("ramp", [0, floor, sill]),
    ...(p.interior
      ? {
          hold: a("hold", [0, floor, 0]),
          ladder: a("ladder", [0, floor, well]),
          upper: a("transfer", [0, deck, well]),
          seat: a("pilot", f.seat, f.swivel),
          eye: a("pilot", f.eye, f.swivel),
        }
      : {}),
  };
}
/** @param patch - Sparse inspector patch. @returns Absolute ship-local poses
 * for attachment, with a level pilot frame in both orientations. */
export function firesprayAnchors(patch: Partial<Controls> = {}) {
  const p = decodeFiresprayParameters(patch),
    f = frame(p);
  const pose = (a: { v: Vec3; pitch: number } | undefined) =>
    a ? { position: f.point(a.v), rotation: rotation(a.pitch - f.swivel) } : undefined;
  const ports = anchors(p);
  return {
    seat: pose(ports.seat),
    eye: pose(ports.eye),
    deck: pose(ports.deck),
    foot: pose(ports.foot),
    threshold: { position: f.point(ports.threshold.v), rotation: rotation(-f.swivel) },
    hold: pose(ports.hold),
    ladder: pose(ports.ladder),
    upper: pose(ports.upper),
  };
}
/** @param p - Bounded ship. @returns LOD-invariant poses, ports, optical
 * ownership and contacts. Only the ROOT rotates, so child offsets are not baked twice. */
export function firesprayConstruction(p: Controls): AssetConstruction {
  const { pieces, contacts, f } = drawing(p);
  const origins = new Map(pieces.map((o) => [o.name, o.centre]));
  const local = (v: Vec3, parent?: string, pitch = 0): LocalPose => {
    if (!parent) return { position: f.point(v), rotation: rotation(-f.swivel) };
    const base = origins.get(parent);
    if (!base) throw Error("Missing Firespray parent " + parent);
    return { position: sub(v, base), rotation: rotation(pitch) };
  };
  const attachments: AttachmentPort[] = Object.entries(anchors(p)).map(([key, a]) => ({
    id: id(key),
    part: id(a.part),
    contract: ports[key as keyof typeof ports],
    pose: local(a.v, a.part, a.pitch),
    version: 1,
    tolerance: 0.002,
    required: true,
  }));
  const radius = p.span / 2 + 0.24;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: p.gear
      ? { min: [-radius, -0.001, -9.25], max: [radius, 8.65, f.nose + 0.1] }
      : { min: [-radius, -0.1, -4.3], max: [radius, f.nose + 9.25, 4.65] },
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
      pose: local(c.centre, c.part, c.pitch),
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
