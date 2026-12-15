import type {
  AssetConstruction, ColliderRecipe, GalleryGeometryQuality, LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { kind, paint, stocks } from "./identity";
import { dimensions, signs, side, tier, wing, type Part, type Put } from "./drawing";
import { mask } from "./mask";
import { belly } from "./belly";
import { disc } from "./disc";
import { fittings } from "./fittings";
import type { HmpControls as P } from "./parameters";

/** Worst case per face: three 24-byte vertices and three 16-bit indices. */
export const limits = [48000,21000,9000].map(maxTriangles=>({maxTriangles,maxBytes:78*maxTriangles}));
/** @param p - Complete, checked controls. @param quality - Presentation tier.
 * @returns A deterministic chart; owners are registered before their children. */
export function drawing(p: P, quality: GalleryGeometryQuality = "standard") {
  const all: Part[] = [], t = tier(quality);
  const put: Put = (name,role,parent,centre,coat,draw,through=2) =>
    all.push({name,role,parent,centre,coat,draw,through});
  disc(p,t,put);
  belly(p,t,put);
  mask(p,t,put);
  fittings(p,t,put);
  return all;
}
const key = (name: string) => parseLocalId(name,"");
const rotation: LocalPose["rotation"] = [0,0,0,1];
/** @param p - Full survey. @returns Conservative transport contact volumes.
 * Cuts through the physical chart are a separate, opt-in Gallery projection. */
export function hmpConstruction(p: P): AssetConstruction {
  const all = drawing(p), {k,x,metric} = dimensions(p);
  const centres = new Map(all.map(o=>[o.name,o.centre]));
  const local = (v: Vec3,parent?: string) => {
    if (!parent) return metric(v);
    const centre = centres.get(parent);
    if (!centre) throw Error("Missing HMP parent " + parent);
    return metric(sub(v,centre));
  };
  const colliders: ColliderRecipe[] = [];
  const contact = (name: string, centre: Vec3, size: Vec3) =>
    colliders.push({part:key(name),id:key(name+".contact"),pose:{position:local(centre,name),rotation},
      shape:{kind:"box",size:metric(size)},response:"solid"});
  contact("hull",[0,0.27,0],[4.76,1.34,9.77]);
  contact("neck",[0,-0.351,3.56],[1.48,1.91,2.262]);
  contact("mask",[0,-0.92,5.24],[2.811,2.064,2.38]);
  for(const d of signs) {
    const id = side(d);
    contact(id+".deck",[d*3.104,0.277,0],[2.644,1.137,7.223]);
    contact(id+".bearing",[d*4.367,0.199,0],[1.445,0.848,2.716]);
    contact(id+".leaf",wing(d,p).at(0.462,0,0),[1.184,1.159,1.37]);
    if(p.pods) contact(id+".saddle",[d*3.044,-0.753,1.112],[2.386,1.044,3.695]);
  }
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: metric([-6.25, -2.1, -5.05]), max: metric([6.25, 1.27, 7.6]) },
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
      deviation: Math.max(k, x) * (level === 0 ? 0 : level === 1 ? 0.185 : 0.42),
      ports: [],
      exactParts: all.filter((o) => level <= o.through).map((o) => key(o.name)),
    })),
  };
}
