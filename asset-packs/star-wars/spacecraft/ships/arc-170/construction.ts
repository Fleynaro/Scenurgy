import type {
  AssetConstruction,
  AttachmentPort,
  GalleryGeometryQuality,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub } from "../../shared/sheet-metal";
import { astromechBay } from "../../shared/astromech-well";
import { starKey } from "../cruiser/identity";
import { seatPort, sightPort, kind, paint, substances } from "./identity";
import { type Arc170Controls, decodeArc170Parameters } from "./parameters";
import { frame, sides, type Piece, type Put } from "./frame";
import { hull, landingGear } from "./hull";
import { greenhouse, furniture } from "./cockpit";
import { blade, wings } from "./wings";
import { nacelle } from "./nacelle";

/** Per-airframe ceilings (separately admitted resident excluded). 78 bytes
 * bounds three independent XYZ+normal records and three 16-bit indices. */
export const limits = [37500, 15500, 7500].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
const key = (s: string) => parseLocalId(s, "/arc170");
const aligned: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Complete drawing. @param quality - Near presentation only. @returns Topology and delayed cuts for the
 * requested model only. A new renderer LOD never changes a fitted part. */
export function drawing(p: Arc170Controls, quality: GalleryGeometryQuality = "standard") {
  const f = frame(p),
    list: Piece[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    list.push({ name, role, parent, centre, coat, draw, through });
  hull(p, f, put);
  for (const station of f.stations) {
    greenhouse(p, f, put, station, p.interior ? quality : undefined);
    if (p.interior) furniture(p, f, put, station, quality);
  }
  greenhouse(p, f, put);
  for (const d of sides) {
    nacelle(p, f, put, d);
    wings(p, f, put, d);
  }
  if (p.gear) landingGear(f, put);
  return list;
}
/** @param patch - Partial airframe controls, not a gallery envelope.
 * @returns Resolved poses in metres; the droid itself is a separate child. */
export function arc170Anchors(patch: Partial<Arc170Controls> = {}) {
  const p = decodeArc170Parameters(patch),
    f = frame(p);
  const pose = (v: Vec3) => ({ position: mul(v, f.k), rotation: aligned });
  return {
    lip: pose(f.lip),
    astromech: pose(f.floor),
    stations: p.interior
      ? f.stations.map((s) => ({
          id: s.id,
          seat: pose(s.seat),
          eye: pose(s.eye),
          hinge: pose(s.pivot),
          boarding: pose(f.at(0, s.y + 1.04, s.seat[2])),
        }))
      : [],
    ...(p.gear ? { deck: pose([0, 0, 0]) } : {}),
    pads: p.gear
      ? f.feet.map(({ id, top }) => ({ id: id + ".shoe", ...pose([top[0], 0, top[2]]) }))
      : [],
  };
}
/** @param p - Complete airframe. @returns One hierarchy shared by physical
 * proxies, optical range bindings, semantic identities and position anchors. */
export function arc170Construction(p: Arc170Controls): AssetConstruction {
  const list = drawing(p),
    f = frame(p),
    { k, at, beam } = f;
  const centres = new Map(list.map((part) => [part.name, part.centre]));
  const local = (v: Vec3, parent?: string) => {
    if (!parent) return mul(v, k);
    const owner = centres.get(parent);
    if (!owner) throw Error("Unknown ARC-170 parent: " + parent);
    return mul(sub(v, owner), k);
  };
  const attachments: AttachmentPort[] = [];
  const port = (
    id: string,
    part: string,
    p: Vec3,
    contract: AttachmentPort["contract"],
    required = true,
  ) =>
    attachments.push({
      id: key(id),
      part: key(part),
      contract,
      version: 1,
      tolerance: 0.001,
      required,
      pose: { position: local(p, part), rotation: aligned },
    });
  if (p.gear) port("deck", "keel", [0, 0, 0], starKey("hand.deckMount"));
  port("astromech", "well", f.floor, starKey("hand.deckMount"), false);
  if (p.interior)
    for (const a of f.stations) {
      port(a.id + ".seat", a.id + ".pad", a.seat, seatPort);
      port(a.id + ".eye", a.id + ".pad", a.eye, sightPort);
    }
  const colliders: ColliderRecipe[] = [];
  const box = (part: string, centre: Vec3, size: Vec3, roll = 0) => {
    colliders.push({
      id: key(part + ".box"),
      part: key(part),
      response: "solid",
      pose: {
        position: local(centre, part),
        rotation: [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)],
      },
      shape: { kind: "box", size: mul(size, k) },
    });
  };
  // Split the solid around the droid berth. A broad "fuselage" collider
  // would block either the service floor or the cockpit even with the lid open.
  const { halfLength: l, halfWidth: w } = astromechBay,
    z = f.lip[2];
  box("well", add(f.floor, [0, -0.036, 0]), [2 * w, 0.072, 2 * l]);
  for (const a of f.stations) {
    box(a.id + ".floor", at(0, a.y - 0.845, a.z), [1.46, 0.086, 2 * a.half]);
    if (p.interior) box(a.id + ".pad", add(a.seat, [0, -0.075, 0]), [0.66, 0.15, 0.61]);
    box(
      a.id + ".hood",
      a.move(at(0, a.y + p.dome * 0.00732, a.z - 0.21)),
      [1.02, 0.073, a.half * 1.11],
      a.a,
    );
  }
  box("aft", at(0, -0.12, -4.358), [1.659, 1.293, 2.293]);
  box("keel", at(0, -0.664, -1.087), [1.58, 0.343, 7.993]);
  box("port.beak.ivory", at(0, -0.254, 4.611), [1.242, 0.963, 2.88]);
  for (const d of sides) {
    const id = d < 0 ? "port" : "starboard";
    box(id + ".ledge", at((d * (0.82 + w)) / 2, 0.85, z), [0.82 - w, 0.86, 2 * l]);
    box((d < 0 ? "left" : "right") + ".side", at((d * (beam + 0.73)) / 2, -0.06, -1.047), [
      beam - 0.73,
      0.835,
      7.58,
    ]);
    box(id + ".pod", at(d * f.engine, 0, 0.477), [1.719 * p.radius, 1.719 * p.radius, 2.304]);
    box(id + ".pod.trunk", at(d * f.engine, 0, -3.067), [p.radius, p.radius, 4.844]);
    for (const face of [-1, 0, 1]) {
      const shape = blade(f, p, d, face),
        part = id + ".wing" + (face === 0 ? "" : face < 0 ? ".lower" : ".upper");
      box(
        part,
        shape.point(0.5, 0, 0),
        [shape.length, shape.thick * 2, face === 0 ? 2.65 : 1.56],
        d * face * f.roll,
      );
    }
  }
  if (p.gear)
    for (const { id, top } of f.feet) {
      const base: Vec3 = [top[0], 0.106, top[2]];
      box(id + ".post", mid(top, base), [0.164, top[1] - 0.106, 0.164]);
      box(id + ".shoe", [top[0], 0.053, top[2]], [0.44, 0.106, 0.596]);
    }
  const x = f.tip + 0.02;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: {
      min: mul([-x, 0, -7.26], k),
      max: mul([x, f.h + Math.max(2.96, f.lift + 0.22), 7.26], k),
    },
    parts: list.map((o) => ({
      id: key(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: key(o.parent) } : {}),
      pose: { position: local(o.centre, o.parent), rotation: aligned },
    })),
    slots: list.map((o) => ({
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
      deviation: k * (level === 0 ? 0 : level === 1 ? 0.129 : 0.716),
      ports: attachments.map((a) => a.id),
      exactParts: list.filter((o) => level <= o.through).map((o) => key(o.name)),
    })),
  };
}
