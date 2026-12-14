import type {
  AssetConstruction,
  ColliderRecipe,
  LocalPose,
  AttachmentPort,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { kind, paint, stocks, ringContract } from "./identity";
import { dimensions, frame, signs, side, head, axle, type Owner, type Put } from "./drawing";
import { bridge } from "./bridge";
import { bank, cells } from "./bank";
import { hull, shoulders } from "./hull";
import { docking } from "./comms";
import type { Cr90Controls as P } from "./parameters";

/** Worst case: three 24-byte hard-edge vertices plus three 16-bit indices. */
export const limits = [48000, 23000, 9500].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: 78 * maxTriangles,
}));
/** @param p - Decoded settings. @returns Deterministic lazy drawing; no
 * triangles are made until the requested LOD is known to the writer. */
export function drawing(p: P) {
  const all: Owner[] = [],
    f = frame(p);
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    all.push({ name, role, parent, centre, coat, draw, through });
  hull(p, f, put);
  bridge(p, f, put);
  shoulders(p, f, put);
  docking(p, f, put);
  bank(put, p);
  return all;
}
const key = (name: string) => parseLocalId(name, "");
const rotation: LocalPose["rotation"] = [0, 0, 0, 1];
/** @param p - Complete controls. @returns Stable analytical part relations,
 * LOD-independent contact proxies and two exterior registration marks.
 * A docking mark is not a traversable opening. The cut engine is opt-in on
 * the Models card, not a promise of persistent World damage in this SDK. */
export function cr90Construction(p: P): AssetConstruction {
  const all = drawing(p),
    f = frame(p),
    { k, x, metric } = dimensions(p);
  const centres = new Map(all.map((o) => [o.name, o.centre]));
  const local = (v: Vec3, parent?: string) => {
    if (!parent) return metric(v);
    const centre = centres.get(parent);
    if (!centre) throw Error("Unknown CR90 parent " + parent);
    return metric(sub(v, centre));
  };
  const colliders: ColliderRecipe[] = [],
    attachments: AttachmentPort[] = [];
  const contact = (name: string, centre: Vec3, size: Vec3) =>
    colliders.push({
      part: key(name),
      id: key(name + ".contact"),
      pose: { position: local(centre, name), rotation },
      shape: { kind: "box", size: metric(size) },
      response: "solid",
    });
  contact("hull", [0, 0, 17], [2 * f.r, 2 * f.r, 28]);
  contact("neck", [0, 0, 42], [2 * f.neck + 2, 12, 22]);
  contact("waist", [0, 0, -12], [13, 13, 31]);
  contact("transom", [0, 0, -30], [36, 14, 5]);
  contact("tower", [0, 0, axle], [10, 22, 10]);
  for (const sign of signs) {
    const id = side(sign);
    contact(id + ".bridge", [sign * f.bridge * 0.5, 0, head], [f.bridge, 13, 13.9]);
    contact(id + ".shoulder", [(sign * (f.shoulder + 5)) / 2, 0, 16.9], [f.shoulder - 5, 8, 22]);
    contact(id + ".dock", [sign * f.dock * 0.5, 0, axle], [f.dock, 10.5, 10.5]);
    // A quarter turn about Y carries local +Z into the outboard normal.
    const dock = id + ".dock.plug";
    attachments.push({
      id: key(id + ".ring"),
      part: key(dock),
      contract: ringContract,
      version: 1,
      pose: {
        position: local([sign * (f.dock + 0.43), 0, axle], dock),
        rotation: [0, sign * Math.SQRT1_2, 0, Math.SQRT1_2],
      },
      required: true,
      tolerance: 0.02 * k,
    });
  }
  for (const cell of cells())
    contact(
      cell.id,
      [cell.x, cell.y, cell.z + 16.65],
      [(8.5 * p.diameter) / 100, (8.5 * p.diameter) / 100, 33.3],
    );
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: metric([-22.82, -15.3, -63.34]), max: metric([22.82, 17.8, 63.34]) },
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
    attachments,
    supports: [],
    colliders,
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      deviation: Math.max(k, x) * (level === 0 ? 0 : level === 1 ? 0.87 : 4.84),
      ports: attachments.map((o) => o.id),
      exactParts: all.filter((o) => level <= o.through).map((o) => key(o.name)),
    })),
  };
}
