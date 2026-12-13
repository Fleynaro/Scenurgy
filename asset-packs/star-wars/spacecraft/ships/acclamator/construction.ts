import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { kind, paint, stocks } from "./identity";
import { shoulders } from "./wing";
import { hull, island, bridgeFrame } from "./hull";
import { mounts, drives } from "./drives";
import { wingFrame, dimensions, stern, bow, mix, type Owner, type Put } from "./drawing";
import type { AcclamatorControls as P } from "./parameters";

/** Three 24-byte vertices and three Uint16 indices at worst. */
export const limits = [34000, 16000, 5500].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
/** @param p - Admitted transport. @returns Lazy drawing shared by construction
 * and buffers. Missing details at mid/far do not erase their logical IDs. */
export function drawing(p: P) {
  const all: Owner[] = [],
    f = wingFrame(p);
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    all.push({ name, role, parent, centre, coat, draw, through });
  shoulders(p, f, put);
  hull(p, f, put);
  island(p, put);
  drives(p, put);
  return all;
}
const key = (name: string) => parseLocalId(name, "");
const rotation: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Decoded recipe. @returns Surface hierarchy, rigid contact
 * approximation and LOD work leases. Ship coordinates have origin at
 * midlength and belt height, with semantic child poses local to parents. */
export function acclamatorConstruction(p: P): AssetConstruction {
  const all = drawing(p),
    { k, x, metric } = dimensions(p),
    f = wingFrame(p);
  const centres = new Map(all.map((o) => [o.name, o.centre]));
  const local = (v: Vec3, parent?: string) => {
    if (!parent) return metric(v);
    const centre = centres.get(parent);
    if (!centre) throw Error("Orphaned Acclamator part " + parent);
    return metric(sub(v, centre));
  };
  // Section boxes avoid a single broad rectangle at the bow. They are
  // not an optical proxy, and do not promise traversable compartments.
  const colliders: ColliderRecipe[] = [];
  const add = (name: string, label: string, centre: Vec3, size: Vec3) =>
    colliders.push({
      part: key(name),
      id: key(name + "." + label),
      pose: { position: local(centre, name), rotation },
      shape: { kind: "box", size: metric(size) },
      response: "solid",
    });
  for (let i = 0; i < 16; i++) {
    const a = mix(stern, bow, i / 16),
      b = mix(stern, bow, (i + 1) / 16),
      z = (a + b) * 0.5;
    const width = f.half(a),
      h = f.skin(0, a, 1),
      bottom = f.skin(0, a, -1);
    add("body", "wing" + String(i), [0, (h + bottom) / 2, z], [width * 2, h - bottom, b - a]);
    const t = Math.max(0, (a + 58) / (bow + 58));
    const keel = mix((65 * p.keelDepth) / 100, 7, t);
    add("keel", "base" + String(i), [0, -keel * 0.5, z], [mix(244, p.bow * 1.76, t), keel, b - a]);
  }
  const tower = bridgeFrame(p);
  add("tail", "aft", [0, -14, -295], [62, 96, 162]);
  add("island", "block", [0, 34, -124], [(178 * p.islandWidth) / 100, 68, 230]);
  add("mast", "neck", [0, (tower.y + 58) / 2, -170], [30, tower.y - 58, 38]);
  add("bridge", "pod", [0, tower.y, -166], [p.capsuleWidth, 22, p.capsuleLength + 10]);
  for (const m of mounts(p))
    add(m.id, "contact", [m.x, m.y, (m.z - 169) / 2], [2.08 * m.r, 2.08 * m.r, -169 - m.z + 4]);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: metric([-230, -82, -376]), max: metric([230, tower.y + 12, bow]) },
    parts: all.map((o) => ({
      id: key(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: key(o.parent) } : {}),
      pose: { position: local(o.centre, o.parent), rotation },
    })),
    slots: all.map((o) => ({
      id: key(o.name + "." + o.coat),
      part: key(o.name),
      appearance: paint(o.coat),
      substance: starKey(stocks[o.coat]),
      optical: { kind: "opaque" },
    })),
    attachments: [],
    supports: [],
    colliders,
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: Math.max(k, x) * (level === 0 ? 0 : level === 1 ? 5 : 16),
      ports: [],
      exactParts: all.filter((o) => level <= o.through).map((o) => key(o.name)),
    })),
  };
}
