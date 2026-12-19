import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
  GalleryStage,
  GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../../ships/cruiser/identity";
import { add, mul, sub, tau } from "../panel-writer";
import { kind, paint, stocks, type sockets } from "./identity";
import { shell } from "./pod";
import { cabin } from "./cabin";
import { layout, type Layout, type Piece, type Put } from "./drawing";
import type { TieControls, TieParameters } from "./parameters";

/** Boxes are independent static proxies in asset coordinates, not optical truth. */
export type Box = (
  part: string,
  name: string,
  at: Vec3,
  size: Vec3,
  rotation?: LocalPose["rotation"],
) => void;
/** A hull edition owns only its differing outer geometry and contact model.
 * No design-name switches: even the free-standing pilot cell is a normal kit. */
export interface TieKit<P extends TieParameters> {
  readonly provider: TieParameters["design"];
  readonly design: TieParameters["design"];
  readonly name: string;
  /** Optional per-dimension exterior framing; never overrides interior views. */
  readonly camera?: (p: P) => GalleryStage["camera"];
  readonly decode: (source: unknown) => P;
  /** Optional aircraft-specific removable instrument pack, independent of geometry tier. */
  readonly instruments?: (p: P, l: Layout, put: Put, quality: GalleryGeometryQuality) => void;
  readonly draw: (p: P, l: Layout, put: Put) => void;
  readonly feet: (p: P) => readonly Vec3[];
  /** Optional spacer behind a longer cylindrical cabin. */
  readonly tailExtension?: (p: P) => number;
  readonly contacts: (p: P, l: Layout, box: Box) => void;
  readonly extent: (p: P) => Vec3;
}
/** Common anchors in the asset frame; ID-bound part-local ports use the same
 * data. An open lid without fitted furniture does not promise a pilot seat. */
export interface TieAnchors {
  readonly mouth: Vec3;
  readonly seat?: Vec3;
  readonly eye?: Vec3;
  readonly grips: readonly Vec3[];
  readonly boarding: boolean;
  readonly feet: readonly Vec3[];
}
/** A 90В° lid is the first angle where the full circular mouth is clear. */
export function anchors<P extends TieParameters>(kit: TieKit<P>, p: P): TieAnchors {
  const l = layout(p);
  return {
    mouth: l.mouth,
    ...(p.interior ? { seat: l.seat, eye: l.eye } : {}),
    grips: p.interior ? [l.grip(-1), l.grip(1)] : [],
    boarding: p.interior && p.opening >= 90,
    feet: p.parked ? kit.feet(p) : [],
  };
}
/** Conservative 3 vertices Г— 24B + 3 indices Г— 2B per triangle, even for fans. */
export const limits = [29000, 12400, 4900].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
/** The additional near glass receivers, sealed CRT housings and lever hardware
 * occupy a distinct lease. A standalone/plain pod keeps its original cost and
 * the Far cut pays nothing; its instruments are genuinely stripped. */
const fittedLimits = [36000, 15500, 4900].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
export const instrumentLimits = <P extends TieParameters>(kit: TieKit<P>, p: P) =>
  kit.instruments && p.interior && p.detailedCockpit ? fittedLimits : limits;
/** @param kit - Wing-module contract. @param p - Complete physical assignment.
 * @param quality - Optional sampling/detail for the pilot station, never its physical identity.
 * @returns A tiny deferred surface tree. No vertex computation during prepare. */
export function drawing<P extends TieParameters>(
  kit: TieKit<P>,
  p: P,
  quality: GalleryGeometryQuality = "standard",
) {
  const l = layout(p),
    list: Piece[] = [];
  const put: Put = (id, role, parent, at, coat, draw, through = 2) =>
    list.push({ id, role, parent, at, coat, draw, through });
  shell(p, l, put, kit.tailExtension?.(p) ?? 0);
  const detailed = p.interior && p.detailedCockpit && kit.instruments;
  cabin(p, l, put, quality, !!detailed);
  if (detailed) detailed(p, l, put, quality);
  kit.draw(p, l, put);
  return list;
}
const key = (id: string) => parseLocalId(id, ""),
  aligned: LocalPose["rotation"] = [0, 0, 0, 1];
/** Tangential facets bound the pilot well instead of placing a solid sphere
 * over it. A second ring forms a clear, fixed-size hatch; only the door
 * collider follows the requested rotation. Ground is always Y=0. */
function capsuleContacts(p: TieControls, l: Layout, box: Box) {
  const r = p.radius;
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count,
      rot: LocalPose["rotation"] = [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
    const spoke = (d: number, y: number): Vec3 => [d * Math.sin(a), y, d * Math.cos(a)];
    box("pod", "side" + String(i), spoke(r - 0.073, l.cy), [0.52 * r, 1.13, 0.12], rot);
    box(
      "throat",
      "lip" + String(i),
      spoke(l.hatchR + 0.172, l.roof - 0.085),
      [0.39, 0.19, 0.344],
      rot,
    );
  }
  box("pod", "base", [0, l.floor - 0.097, 0], [1.2, 0.18, 1.2]);
  box("window", "pane", [0, l.cy, l.front], [1.7 * p.port, 1.7 * p.port, 0.048]);
  box(
    "lid",
    "door",
    add(l.lid, mul(l.lidUp, 0.027)),
    [p.hatch + 0.07, 0.054, p.hatch + 0.07],
    [-Math.sin(l.theta / 2), 0, 0, Math.cos(l.theta / 2)],
  );
  if (!p.interior) return;
  box("chair", "cushion", [0, l.seatY - 0.055, l.seatZ], [p.seatWidth, 0.11, p.seatDepth]);
  box(
    "chair.back",
    "rest",
    [0, l.seatY + 0.338, l.seatZ - p.seatDepth / 2 - 0.061],
    [p.seatWidth, 0.86, 0.122],
  );
  box("column", "post", [0, l.cy - 0.512, p.yokeReach], [0.21, 0.79, 0.135]);
  for (const side of [-1, 1])
    box(
      side < 0 ? "portBank" : "starboardBank",
      "shelf",
      [side * (p.seatWidth / 2 + 0.197), l.floor + p.console - 0.065, 0.14],
      [0.267, 0.14, 0.85],
    );
}
/** @returns LOD-independent physical/semantic contract. Part, collider and port
 * centres are translated relative to their actual owners, not assumed at zero. */
export function construction<P extends TieParameters>(kit: TieKit<P>, p: P): AssetConstruction {
  const l = layout(p),
    list = drawing(kit, p),
    map = new Map(list.map((piece) => [piece.id, piece.at]));
  const rel = (point: Vec3, part?: string): Vec3 => {
    if (!part) return point;
    const centre = map.get(part);
    if (!centre) throw Error("TIE: missing parent " + part);
    return sub(point, centre);
  };
  const attachments: AttachmentPort[] = [],
    colliders: ColliderRecipe[] = [];
  const port = (
    id: string,
    contract: keyof typeof sockets,
    part: string,
    point: Vec3,
    rotation: LocalPose["rotation"] = aligned,
  ) => {
    attachments.push({
      id: key(id),
      part: key(part),
      contract: starKey("tie.port." + contract),
      version: 1,
      pose: { position: rel(point, part), rotation },
      tolerance: 0.001,
      required: true,
    });
  };
  const a = anchors(kit, p);
  if (a.boarding) port("entry", "board", "throat", a.mouth, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
  if (a.seat && a.eye) {
    port("pilot", "sit", "chair", a.seat);
    port("sight", "see", "chair", a.eye);
  }
  a.grips.forEach((g, i) => {
    const installed = p.detailedCockpit && kit.instruments ? "live.stick." : "";
    port(i ? "rightHand" : "leftHand", "hold", installed + (i ? "rightGrip" : "leftGrip"), g);
  });
  a.feet.forEach((pt, i) => {
    port("foot" + String(i), "land", i ? "starboard" : "port", pt, [
      Math.SQRT1_2,
      0,
      0,
      Math.SQRT1_2,
    ]);
  });
  const box: Box = (part, id, point, size, rotation = aligned) => {
    colliders.push({
      id: key(part + "." + id),
      part: key(part),
      response: "solid",
      pose: { position: rel(point, part), rotation },
      shape: { kind: "box", size },
    });
  };
  capsuleContacts(p, l, box);
  kit.contacts(p, l, box);
  const [x, y, z] = kit.extent(p);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-x, 0, -z], max: [x, Math.max(y, l.cy + p.radius + p.hatch + 0.2), z] },
    parts: list.map((s) => ({
      id: key(s.id),
      type: kind(s.role),
      pose: { position: rel(s.at, s.parent), rotation: aligned },
      ...(s.parent ? { parent: key(s.parent) } : {}),
    })),
    slots: list.map((s) => ({
      id: key(s.id + "." + s.coat),
      part: key(s.id),
      substance: starKey(stocks[s.coat]),
      appearance: paint(s.coat),
      optical:
        s.coat === "glass"
          ? { kind: "transmissive", transmittance: 1 - p.opacity / 100 }
          : { kind: "opaque" },
    })),
    attachments,
    colliders,
    body: { kind: "static" },
    supports: [],
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: instrumentLimits(kit, p).map((limit, level) => ({
      ...limit,
      level,
      deviation: level === 0 ? 0 : level === 1 ? 0.086 : 1.35,
      ports: attachments.map((v) => v.id),
      exactParts: list.filter((v) => v.through >= level).map((v) => key(v.id)),
    })),
  };
}
