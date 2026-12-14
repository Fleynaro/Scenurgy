import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub } from "../../shared/sheet-metal";
import { astromechBay } from "../../shared/astromech-well";
import { starKey } from "../cruiser/identity";
import { seatPort, sightPort, kind, paint, substances } from "./identity";
import { type Delta7Controls, decodeDelta7Parameters } from "./parameters";
import { frame, sides, type Piece, type Put } from "./frame";
import { airframe, drives, landingGear } from "./hull";
import { receiver } from "./well";
import { pilotTub } from "./cockpit";
/** Per-airframe ceilings (separately admitted resident excluded). 78 bytes
 * bounds three independent XYZ+normal records and three 16-bit indices. */
export const limits = [28500, 12500, 5800].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
const key = (s: string) => parseLocalId(s, "/delta7");
const aligned: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param quality - Near instrument stock. Only the emitted facets vary.
 * @param p - Complete drawing. @returns Topology and delayed cuts for the
 * requested model only. A new renderer LOD never changes a fitted part. */
export function drawing(p: Delta7Controls, quality: GalleryGeometryQuality = "standard") {
  const f = frame(p),
    list: Piece[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    list.push({ name, role, parent, centre, coat, draw, through });
  airframe(p, f, put);
  receiver(p, f, put);
  pilotTub(p, f, put, quality);
  drives(p, f, put);
  if (p.gear) landingGear(p, f, put);
  return list;
}
/** @param patch - Partial airframe controls, not a gallery envelope.
 * @returns Resolved poses in metres; the droid itself is a separate child. */
export function delta7Anchors(patch: Partial<Delta7Controls> = {}) {
  const p = decodeDelta7Parameters(patch),
    f = frame(p);
  const pose = (v: Vec3) => ({ position: mul(v, f.k), rotation: aligned });
  return {
    lip: pose(f.lip),
    astromech: pose(f.floor),
    ...(p.interior ? { seat: pose(f.seat), eye: pose(f.eye) } : {}),
    ...(p.gear ? { deck: pose([0, 0, 0]) } : {}),
    pads: p.gear
      ? f.feet.map(({ id, base }) => ({ id: id + ".shoe", ...pose([base[0], 0, base[2]]) }))
      : [],
  };
}
/** @param p - Complete airframe. @returns One hierarchy shared by physical
 * proxies, optical range bindings, semantic identities and position anchors. */
export function delta7Construction(p: Delta7Controls): AssetConstruction {
  const list = drawing(p),
    f = frame(p),
    { k, at, beam } = f;
  const centres = new Map(list.map((part) => [part.name, part.centre]));
  const local = (v: Vec3, parent?: string) => {
    if (!parent) return mul(v, k);
    const owner = centres.get(parent);
    if (!owner) throw Error("Unknown Delta-7 parent: " + parent);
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
  if (p.interior) {
    port("seat", "pilot.pad", f.seat, seatPort);
    port("eye", "pilot.pad", f.eye, sightPort);
  }
  const colliders: ColliderRecipe[] = [];
  // The split envelope follows the cut plan. A single solid box
  // would obstruct both replaceable equipment apertures.
  const box = (
    part: string,
    centre: Vec3,
    size: Vec3,
    rotation: LocalPose["rotation"] = aligned,
  ) => {
    colliders.push({
      id: key(part + ".box"),
      part: key(part),
      response: "solid",
      pose: { position: local(centre, part), rotation },
      shape: { kind: "box", size: mul(size, k) },
    });
  };
  const { halfWidth: w, halfLength: l } = astromechBay;
  box("well", add(f.floor, [0, -0.018, 0]), [2 * w, 0.036, 2 * l]);
  box("keel", at(0, -0.325, -2.25), [1.1, 0.08, 1.86]);
  box("nose", at(0, -0.055, 1.05), [0.61, 0.1, 2.12]);
  box("fin", at(0, p.fin * 0.46, -3.61), [0.08, p.fin * 0.92, 0.43]);
  box(
    "canopy",
    f.move(at(0, 0.394 + p.rise, -2.568)),
    [0.59, 0.027, 0.49],
    [0, 0, Math.sin(f.roll / 2), Math.cos(f.roll / 2)],
  );
  for (const d of sides) {
    const id = d < 0 ? "port" : "starboard";
    box(id + ".wing", at(d * (beam / 2 + 0.04), -0.08, -2.29), [beam - 1, 0.18, 1.25]);
    box(id + ".engine", at((d * p.spacing) / 2, -0.427, -2.59), [
      1.7 * p.radius,
      1.7 * p.radius,
      1.7,
    ]);
    box(id + ".sill", at(d * 0.535, 0.047, -2.27), [0.14, 0.7, 1.8]);
    box(id + ".bulkhead", add(f.floor, [0, 0.3825, d * (l + 0.014)]), [2 * w, 0.765, 0.028]);
    box(id + ".wall", add(f.floor, [d * (w + 0.014), 0.3825, 0]), [0.028, 0.765, 2 * l]);
  }
  if (p.gear)
    for (const { id, top, base } of f.feet) {
      box(id + ".shoe", base, [0.23, 0.1, p.shoe]);
      // Rotate +Y onto the actual inclined member using a shortest-arc
      // quaternion: normalize([cross(up,v),length(v)+dot(up,v)]).
      const start = add(base, [0, 0.057, 0]),
        [x, y, z] = sub(top, start);
      const length = Math.hypot(x, y, z),
        norm = Math.hypot(z, x, length + y);
      box(
        id + ".post",
        mid(top, start),
        [0.096, length, 0.096],
        [z / norm, 0, -x / norm, (length + y) / norm],
      );
    }
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: {
      min: mul([-beam - 0.006, 0, -4.001], k),
      max: mul([beam + 0.006, f.h + 1.72, 4.001], k),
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
