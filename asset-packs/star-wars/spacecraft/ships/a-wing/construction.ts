import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  GalleryGeometryQuality,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { mid, mul, radians, sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { eyePort, kind, paint, seatPort, stocks } from "./identity";
import { frame, name, sample, scale, sides, type Cut, type Put } from "./drawing";
import { cockpit } from "./cockpit";
import { hull, undercarriage } from "./hull";
import { pods } from "./pods";
import { decodeArrowParameters, type ArrowControls as P } from "./parameters";

/** Three unshared XYZ/normal records and three Uint16 indices bound the
 * worst case at 78 bytes/triangle. All three fit the standard gallery lease. */
export const limits = [46000, 20000, 8500].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
const deviationMetres = [0, 0.18, 0.57] as const;
/** @param p - Validated drawing. @param quality - Observer tessellation only.
 * @returns One stable semantic tree with deferred fabrication, not a mesh per ID. */
export function drawing(p: P, quality?: GalleryGeometryQuality) {
  const f = frame(p),
    n = sample(quality),
    list: Cut[] = [];
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    list.push({ name, role, parent, centre, coat, draw, through });
  hull(p, f, put, n);
  for (const d of sides) pods(p, f, put, d, n);
  undercarriage(p, f, put);
  cockpit(p, f, put, n);
  return list;
}
/** @param patch - Sparse model controls. @returns Contact and eye coordinates
 * in the very same raw model frame seen by SpaceSim; no recentering. */
export function arrowAnchors(patch: Partial<P> = {}) {
  const p = decodeArrowParameters(patch),
    f = frame(p),
    k = scale(p);
  return { seat: mul(f.seat, k), eye: mul(f.eye, k) };
}
const key = (s: string) => parseLocalId(s, "/arrow");
type Rotation = LocalPose["rotation"];
/** Quaternion for a roll followed by a pitch. Multiplication order matters
 * for the canopy and splayed stabilizers, which have distinct local frames. */
function turns(a = 0, b = 0): Rotation {
  const s = Math.sin(a / 2),
    c = Math.cos(a / 2),
    t = Math.sin(b / 2),
    r = Math.cos(b / 2);
  return [s * r, -s * t, c * t, c * r];
}
/** @param p - Admitted drawing. @returns Physical proxies, posed attachments,
 * hierarchy and the exact range list at all three optical resolutions.
 * Proxies are deliberately split so the pilot's volume is empty. */
export function arrowConstruction(p: P): AssetConstruction {
  const list = drawing(p),
    k = scale(p),
    f = frame(p),
    { at } = f;
  const centres = new Map(list.map((x) => [x.name, x.centre]));
  const local = (v: Vec3, parent?: string) => {
    if (!parent) return mul(v, k);
    const c = centres.get(parent);
    if (!c) throw Error("Unknown Arrow parent: " + parent);
    return mul(sub(v, c), k);
  };
  const attachments: AttachmentPort[] = [];
  const port = (id: string, part: string, v: Vec3, contract: AttachmentPort["contract"]) =>
    attachments.push({
      id: key(id),
      part: key(part),
      contract,
      version: 1,
      tolerance: 0.001,
      required: true,
      pose: { position: local(v, part), rotation: turns() },
    });
  port("seat", "pilot.pad", f.seat, seatPort);
  port("eye", "pilot.pad", f.eye, eyePort);
  if (p.park === 100) port("deck", "keel", [0, 0, 0], starKey("hand.deckMount"));
  const colliders: ColliderRecipe[] = [];
  const box = (part: string, c: Vec3, size: Vec3, rotation = turns()) =>
    colliders.push({
      id: key(part + ".box"),
      part: key(part),
      response: "solid",
      pose: { position: local(c, part), rotation },
      shape: { kind: "box", size: mul(size, k) },
    });
  box("nose", at(0, 0, 1.67), [1.02, 0.31, 1.74], turns());
  box("keel", at(0, -0.41, -0.02), [1.14, 0.07, 1.51]);
  box("tail", at(0, 0.049, -1.52), [1.29, 0.72, 1.96]);
  box("canopy", f.open(at(0, 0.433 + p.rise, -0.195)), [0.22, 0.025, 0.26], turns(0, f.angle));
  for (const d of sides) {
    const id = name(d);
    box(id + ".cheek", at(d * 0.53, 0.01, 0.049), [0.094, 0.59, 1.008]);
    box(id + ".wing", at(d * 0.987, 0, 0.412), [0.449, 0.39, 1.985]);
    box(id + ".tip", at(d * 0.28, 0, 3.45 - p.notch / 2), [0.375, 0.06, p.notch]);
    box(id + ".pod", f.pod(d, -1.69), [p.bore * 1.32, p.bore * 1.32, 1.85]);
    for (const e of sides) {
      const vane = f.vane(d, e);
      box(
        vane.id,
        vane.point((vane.ht + 0.428) * 0.5, -2.418),
        [0.04, vane.ht - 0.56, 1.08],
        turns(0, d * radians(p.cant)),
      );
    }
  }
  for (const { id, top, toe, a } of f.legs) {
    box(id + ".leg.shoe", toe, [0.22, 0.09, p.foot], turns(a));
    const [x, y, z] = sub(top, toe),
      l = Math.hypot(x, y, z);
    box(id + ".leg", mid(top, toe), [0.116, l, 0.116], turns(Math.atan2(z, y)));
  }
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    // All stations, including the raised hatch, clear the shoulder
    // envelope. The extra millimetre guards Float32 tip rounding.
    bounds: { min: mul([-2.51, -0.002, -3.451], k), max: mul([2.51, f.h + 1.594, 3.451], k) },

    parts: list.map((o) => ({
      id: key(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: key(o.parent) } : {}),
      pose: { position: local(o.centre, o.parent), rotation: turns() },
    })),
    slots: list.map((o) => ({
      id: key(o.name + "." + o.coat),
      part: key(o.name),
      appearance: paint(o.coat),
      substance: starKey(stocks[o.coat]),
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
    lods: limits.map((limit, level) => {
      const deviation = deviationMetres[level];
      if (deviation === undefined) throw RangeError("Missing Arrow LOD deviation");
      return {
        ...limit,
        level,
        deviation: k * deviation,
        ports: attachments.map((a) => a.id),
        exactParts: list.filter((o) => o.through >= level).map((o) => key(o.name)),
      };
    }),
  };
}
