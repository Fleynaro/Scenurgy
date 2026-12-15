import type {
  AssetConstruction,
  ColliderRecipe,
  GalleryGeometryQuality,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { mul, sub, radians } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { kind, paint, stocks, spokes } from "./identity";
import { origin, sampling, scale, sector, type Owner, type Put } from "./drawing";
import { brain } from "./orb";
import { chart, crescent } from "./crescent";
import { engine, engineAxis, spine } from "./drives";
import type { TriControls as P } from "./parameters";

/** Three XYZ + normal records and three Uint16 indices bound a triangle
 * even in the absence of quad sharing. The standard inspection lease
 * admits at most 50k triangles, including the Ultra geometry tier. */
export const limits = [46000, 20000, 8500].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
/** @param p - Complete shape. @param quality - Observer-only curve budget.
 * @returns Delayed drawing: construction and fabrication share one order
 * and owner vocabulary. No tessellation occurs at preparation time. */
export function drawing(p: P, quality?: GalleryGeometryQuality) {
  const list: Owner[] = [],
    n = sampling(quality);
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    list.push({ name, role, parent, centre, coat, draw, through });
  brain(p, put, n);
  spine(put, n);
  for (const id of spokes) {
    const frame = sector(id);
    crescent(p, put, frame, n);
    engine(p, put, frame, n);
  }
  return list;
}
const key = (id: string) => parseLocalId(id, "/tri");
const rotation: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Sealed assignments. @returns Survey in metres. The common
 * frame is centred between the outer tips, +Z forward. Loose spherical
 * proxies follow the bent arms instead of filling their negative spaces;
 * none of them is used as an optical sample or pilot attachment. */
export function triConstruction(p: P): AssetConstruction {
  const parts = drawing(p),
    k = scale(p),
    centres = new Map(parts.map((o) => [o.name, o.centre]));
  const local = (point: Vec3, parent?: string) => {
    if (!parent) return mul(point, k);
    const c = centres.get(parent);
    if (!c) throw Error("Missing Tri-Fighter parent: " + parent);
    return mul(sub(point, c), k);
  };
  const colliders: ColliderRecipe[] = [];
  const shell = (part: string, point: Vec3, r: number, index = 0) =>
    colliders.push({
      id: key(part + ".contact" + String(index)),
      part: key(part),
      response: "solid",
      pose: { position: local(point, part), rotation },
      shape: { kind: "sphere", radius: r * k },
    });
  shell("core", origin, 106);
  shell("brow", [0, 0, 153], 41);
  for (const id of spokes) {
    const f = sector(id),
      { yz } = chart(p, f),
      c = engineAxis(p, f);
    for (const [i, angle] of [8, 31, 55].entries()) {
      shell(id + ".fore", yz(radians(angle), 0.48), 65, i);
      shell(id + ".aft", yz(-radians(angle), 0.48), 62, i);
    }
    colliders.push({
      id: key(id + ".drive.contact"),
      part: key(id + ".drive"),
      response: "solid",
      pose: { position: local(c(-248), id + ".drive"), rotation },
      shape: { kind: "box", size: mul([p.bore * 0.89, p.bore * 0.89, 244], k) },
    });
  }
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: mul([-312, -242, -371], k), max: mul([312, 302, 371], k) },
    parts: parts.map((o) => ({
      id: key(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: key(o.parent) } : {}),
      pose: { position: local(o.centre, o.parent), rotation },
    })),
    slots: parts.map((o) => ({
      id: key(o.name + "." + o.coat),
      part: key(o.name),
      appearance: paint(o.coat),
      substance: starKey(stocks[o.coat]),
      optical: { kind: "opaque" },
    })),
    colliders,
    body: { kind: "kinematic" },
    attachments: [],
    supports: [],
    // Only flight inspection has editable damage. No fake World state
    // or hidden human rider is synthesized by the lightweight provider.
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: k * (level === 0 ? 0 : level === 1 ? 12 : 36),
      ports: [],
      exactParts: parts.filter((part) => part.through >= level).map((part) => key(part.name)),
    })),
  };
}
