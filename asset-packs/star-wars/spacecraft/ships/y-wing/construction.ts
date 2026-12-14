import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  GalleryGeometryQuality,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub } from "../../shared/sheet-metal";
import { astromechBay } from "../../shared/astromech-well";
import { starKey } from "../cruiser/identity";
import { seatPort, sightPort, kind, paint, substances } from "./identity";
import { type YWingControls, decodeYWingParameters } from "./parameters";
import { frame, sides, type Piece, type Put } from "./frame";
import { commandPod, machinery, landingGear } from "./hull";
import { canopy, interior } from "./cockpit";
import { nacelle } from "./nacelle";

/** Per-airframe ceilings (separately admitted resident excluded). 78 bytes
 * bounds three independent XYZ+normal records and three 16-bit indices. */
export const limits = [28500, 12500, 5800].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
const key = (s: string) => parseLocalId(s, "/yWing");
const aligned: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Complete drawing. @param quality - Additional near-surface samples only. @returns Topology and delayed cuts for the
 * requested model only. A new renderer LOD never changes a fitted part. */
export function drawing(p: YWingControls, quality: GalleryGeometryQuality = "standard") {
  const f = frame(p),
    list: Piece[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    list.push({ name, role, parent, centre, coat, draw, through });
  machinery(p, f, put);
  commandPod(p, f, put);
  canopy(p, f, put);
  if (p.interior) interior(p, f, put, quality);
  for (const d of sides) nacelle(p, f, put, d);
  if (p.gear) landingGear(f, put);
  return list;
}
/** @param patch - Partial airframe controls, not a gallery envelope.
 * @returns Resolved poses in metres; the droid itself is a separate child. */
export function yWingAnchors(patch: Partial<YWingControls> = {}) {
  const p = decodeYWingParameters(patch),
    f = frame(p);
  const pose = (v: Vec3) => ({ position: mul(v, f.k), rotation: aligned });
  return {
    lip: pose(f.lip),
    astromech: pose(f.floor),
    ...(p.interior ? { seat: pose(f.seat), eye: pose(f.eye) } : {}),
    ...(p.gear ? { deck: pose([0, 0, 0]) } : {}),
    pads: p.gear
      ? f.feet.map(({ id, top }) => ({ id: id + ".shoe", ...pose([top[0], 0, top[2]]) }))
      : [],
  };
}
/** @param p - Complete airframe. @returns One hierarchy shared by physical
 * proxies, optical range bindings, semantic identities and position anchors. */
export function yWingConstruction(p: YWingControls): AssetConstruction {
  const list = drawing(p),
    f = frame(p),
    { k, at, beam } = f;
  const centres = new Map(list.map((part) => [part.name, part.centre]));
  const local = (v: Vec3, parent?: string) => {
    if (!parent) return mul(v, k);
    const owner = centres.get(parent);
    if (!owner) throw Error("Unknown Y-wing parent: " + parent);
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
  const box = (part: string, centre: Vec3, size: Vec3, pitch = 0) => {
    colliders.push({
      id: key(part + ".box"),
      part: key(part),
      response: "solid",
      pose: {
        position: local(centre, part),
        rotation: [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)],
      },
      shape: { kind: "box", size: mul(size, k) },
    });
  };
  // Split the solid around the droid berth. A broad "fuselage" collider
  // would block either the service floor or the cockpit even with the lid open.
  const { halfLength: l, halfWidth: w } = astromechBay,
    z = f.lip[2];
  box("well", add(f.floor, [0, -0.036, 0]), [2 * w, 0.072, 2 * l]);
  box("spar", at(0, 0.021, (-3.09 + z - l) / 2), [beam * 1.66, 1.089, 3.09 + z - l]);
  box("throat", at(0, 0.005, (3.02 + z + l) / 2), [1.36, 1.015, 3.02 - z - l]);
  box("pod", at(0, -0.388, 4.335), [1.28, 0.187, 2.63]);
  box("pod.nose", at(0, -0.025, 6.295), [1.277, 0.467, 1.31]);
  box("canopy", f.move(at(0, 1.198, 3.814)), [1.035, 0.079, 1.488], f.pitch);
  box(
    "windshield",
    f.move(at(0, 0.82, 5.095)),
    [1.01, 0.03, Math.hypot(0.72, 1.09)],
    f.pitch + Math.atan2(0.72, 1.09),
  );
  for (const d of sides) {
    const id = d < 0 ? "port" : "starboard";
    box(id + ".ledge", at((d * (0.677 + w)) / 2, 0.2325, z), [0.677 - w, 0.825, 2 * l]);
    box(id + ".cheek", at((d * (p.noseWidth / 2 + 0.64)) / 2, 0, 4.362), [
      p.noseWidth / 2 - 0.64,
      0.727,
      2.674,
    ]);
    const width = p.span / 2 - p.radius + 0.106 - beam;
    box(id + ".pod.wing", at(d * (beam + width / 2), 0.02, -1.519), [width, 0.279, 1.686]);
    box(id + ".pod", at((d * p.span) / 2, 0, -0.527), [p.radius * 1.744, p.radius * 1.744, 5.048]);
  }
  if (p.gear)
    for (const { id, top } of f.feet) {
      const base: Vec3 = [top[0], 0.106, top[2]];
      box(id + ".post", mid(top, base), [0.164, top[1] - 0.106, 0.164]);
      box(id + ".shoe", [top[0], 0.053, top[2]], [0.44, 0.106, 0.596]);
    }
  const x = p.span / 2 + p.radius + 0.16;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: mul([-x, 0, -8], k), max: mul([x, f.h + 3.2, 8.001], k) },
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
