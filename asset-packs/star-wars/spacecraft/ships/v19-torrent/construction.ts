import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  GalleryGeometryQuality,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { add, mid, radians, sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { kind, paint, substances, pilotPort, eyePort } from "./identity";
import { decodeTorrentParameters, type TorrentControls as P } from "./parameters";
import {
  frames,
  sides,
  name,
  finishDetail,
  deck,
  floor,
  sill,
  type Owner,
  type Register,
} from "./frames";
import { body, engine, gear } from "./hull";
import { foil, stabilizer } from "./foils";
import { cockpit } from "./cockpit";

/** Worst case: three unshared XYZ+normal samples plus three Uint16 indices
 * per triangle. The work lease is a single two-pass indexed assembly. */
export const limits = [39000, 15700, 7100].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
const key = (id: string) => parseLocalId(id, "/torrent");
const identity: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Complete recipe. @param quality - Near-only graphics budget.
 * @returns Stable instances; draw functions allocate only on emission. */
export function drawing(p: P, quality?: GalleryGeometryQuality) {
  const f = frames(p),
    parts: Owner[] = [],
    d = finishDetail(quality);
  const put: Register = (name, role, parent, centre, coat, draw, through = 2) =>
    parts.push({ name, role, parent, centre, coat, draw, through });
  body(p, f, put);
  for (const side of sides) {
    engine(p, f, put, side, d);
    foil(p, f, side, put, d);
  }
  stabilizer(p, f, put);
  gear(f, put);
  cockpit(p, f, put, d);
  return parts;
}
/** @param patch - Airframe controls only (no resident appearance).
 * @returns Native service-deck floor and pilot sightline in the same
 * metre coordinate system as indexed positions. */
export function torrentAnchors(patch: Partial<P> = {}) {
  const p = decodeTorrentParameters(patch),
    f = frames(p);
  const pose = (position: Vec3) => ({ position, rotation: identity });
  return {
    seat: pose(f.seat),
    eye: pose(f.eye),
    ...(p.astromech ? { astromech: pose(f.well.base), lip: pose(f.well.lip) } : {}),
    ...(p.park === 100 ? { deck: pose([0, deck, 0]) } : {}),
  };
}
/** @param p - Checked recipe. @returns Semantic occurrences and kinematic
 * proxies. The contact stock is split around BOTH empty volumes. Motion
 * controls in Models move visible stock; this is the recipe pose only. */
export function torrentConstruction(p: P): AssetConstruction {
  const all = drawing(p),
    f = frames(p),
    origins = new Map(all.map((o) => [o.name, o.centre]));
  const local = (at: Vec3, parent?: string) => {
    if (!parent) return at;
    const base = origins.get(parent);
    if (!base) throw Error("Unresolved V-19 owner " + parent);
    return sub(at, base);
  };
  const attachments: AttachmentPort[] = [],
    colliders: ColliderRecipe[] = [];
  const port = (part: string, id: string, point: Vec3, contract: AttachmentPort["contract"]) =>
    attachments.push({
      id: key(id),
      part: key(part),
      pose: { position: local(point, part), rotation: identity },
      contract,
      version: 1,
      tolerance: 0.002,
      required: true,
    });
  port("pilot", "seat", f.seat, pilotPort);
  port("pilot", "eye", f.eye, eyePort);
  if (p.park === 100) port("keel", "deck", [0, deck, 0], starKey("hand.deckMount"));
  if (p.astromech) port("socket", "astromech", f.well.base, starKey("hand.deckMount"));
  const box = (
    part: string,
    id: string,
    centre: Vec3,
    size: Vec3,
    rotation: LocalPose["rotation"] = identity,
  ) =>
    colliders.push({
      id: key(part + "." + id),
      part: key(part),
      pose: { position: local(centre, part), rotation },
      shape: { kind: "box", size },
      response: "solid",
    });
  const tilt = (angle: number): LocalPose["rotation"] => [
    Math.sin(angle / 2),
    0,
    0,
    Math.cos(angle / 2),
  ];
  box("bath", "contact", [0, floor - 0.032, 0.382], [0.992, 0.064, 1.695]);
  box("keel", "base", [0, -0.648, 0.05], [0.821, 0.225, 3.35]);
  box("bow", "nose", [0, -0.117, 2.112], [0.735, 0.431, 1.776]);
  box("aft", "wall", [0, 0.02, -1.028], [1, 1.23, 1.136]);
  box(
    "canopy.glass",
    "crown",
    f.canopy.move([0, sill + p.crown / 100 - 0.049, 0.014]),
    [0.466, 0.066, 0.895],
    tilt(-radians(p.canopy)),
  );
  const w = f.well;
  if (p.astromech) {
    box("socket", "floor", add(w.base, [0, -0.053, 0]), [1.011, 0.106, 0.75]);
    for (const side of sides) {
      box(
        "socket",
        "wall" + name(side),
        add(w.base, [side * 0.465, 0.377, 0]),
        [0.06, 0.754, 0.748],
      );
      box(
        "socket",
        "stop" + name(side),
        add(w.base, [0, 0.377, side * 0.342]),
        [0.871, 0.754, 0.064],
      );
    }
  }
  for (const side of sides) {
    const id = name(side),
      b = f.blade(side);
    box(id + ".cheek", "edge", [side * 0.581, -0.117, 0.382], [0.178, 0.882, 1.684]);
    const shoulder = (label: string, a: number, b: number, c: number, d: number) =>
      box(id + ".wing", label, [(side * (a + b)) / 2, 0.036, (c + d) / 2], [b - a, 0.342, d - c]);
    if (p.astromech && w.sign === side) {
      shoulder("outer", w.right, f.hub, -1.366, 2.236);
      shoulder("inner", 0.521, w.left, -1.366, 2.236);
      shoulder("back", w.left, w.right, -1.366, w.back);
      shoulder("forward", w.left, w.right, w.nose, 2.236);
    } else shoulder("slab", 0.521, f.hub, -1.366, 2.236);
    box(id + ".pod", "barrel", [side * f.hub, 0, 0.563], [f.radius * 1.86, f.radius * 1.86, 3.91]);
    box(
      id + ".pod.drive",
      "drive",
      [side * f.hub, 0, -2.16],
      [f.radius * 1.29, f.radius * 1.29, 1.68],
    );
    box(
      b.id,
      "blade",
      b.at(0.0052 * p.reach, 0, 0.001 * p.sweep),
      [0.0096 * p.reach, 0.123, 2.41],
      [0, 0, Math.sin(b.roll / 2), Math.cos(b.roll / 2)],
    );
  }
  box(
    "tail",
    "fin",
    f.tail.at([0, -0.005 * p.tail, -0.421]),
    [0.11, p.tail / 100, 1.117],
    tilt(f.tail.angle),
  );
  for (const l of f.legs) {
    box(l.id, "strut", mid(l.top, l.heel), [0.139, l.reach, 0.139], tilt(l.angle));
    box(l.id + ".shoe", "sole", l.shoe, [0.232, 0.096, 0.244], tilt(l.angle));
  }
  const span = f.hub + p.reach / 100 + 0.35;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-span, -6.94, -6.81], max: [span, 6.94, 3.014] },
    parts: all.map((o) => ({
      id: key(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: key(o.parent) } : {}),
      pose: { position: local(o.centre, o.parent), rotation: identity },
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
      deviation: level === 0 ? 0 : level === 1 ? 0.082 : 0.31,
      ports: attachments.map((a) => a.id),
      exactParts: all.filter((o) => o.through >= level).map((o) => key(o.name)),
    })),
  };
}
