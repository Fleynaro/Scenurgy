import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { mul, sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { ports, kind, paint, stocks } from "./identity";
import { at, frame, sides, type Owner, type Put } from "./drawing";
import { coreShip, carriage } from "./core";
import { ringShip } from "./ring";
import { stern } from "./stern";
import { decodeLucrehulkParameters, type LucrehulkControls as P } from "./parameters";

/** 3 unshared position/normal vertices and 3 short indices per triangle,
 * using the standard 50k inspection budget, not a whole-level exemption. */
export const limits = [50000, 26000, 10300].map((maxTriangles) => ({
  maxTriangles,
  maxBytes: maxTriangles * 78,
}));
/** @param p - Admitted controls. @returns Addressable pieces with deferred
 * geometry; no dense shell is built when only far detail was requested. */
export function drawing(p: P) {
  const all: Owner[] = [],
    f = frame(p);
  const put: Put = (name, role, parent, centre, coat, draw, through = 2) =>
    all.push({ name, role, parent, centre, coat, draw, through });
  if (p.ring) {
    ringShip(p, f, put);
    stern(p, f, put);
  }
  if (p.core) coreShip(p, f, put);
  return all;
}
const id = (name: string) => parseLocalId(name, "");
const yaw = (a: number): LocalPose["rotation"] => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
/** @param p - Complete design. @returns Model-space coupling datums,
 * not mechanical authorizations. Two identical seat frames coincide at
 * release zero. At a partially extended stroke no support is promised. */
function anchors(p: P) {
  const f = frame(p);
  const rows: {
    key: string;
    owner: string;
    at: Vec3;
    angle: number;
    contract: keyof typeof ports;
  }[] = [];
  if (p.ring) {
    rows.push({
      key: "berth",
      owner: "arm.seat",
      at: [0, 0, -f.arm],
      angle: 0,
      contract: "coupler",
    });
    for (const sign of sides) {
      const name = sign < 0 ? "port" : "starboard";
      rows.push({
        key: name + ".threshold",
        owner: name + ".hangar.deck",
        at: at(sign * f.a, f.middle, -f.y),
        angle: sign * (f.a - Math.PI / 2),
        contract: "apron",
      });
    }
  }
  if (p.core) {
    rows.push({
      key: "socket",
      owner: "core.socket",
      at: [0, f.drop, -f.neck],
      angle: 0,
      contract: "coupler",
    });
    if (p.gear === 1)
      for (let i = 0; i < p.legs; i++) {
        const { a, pad, id: name } = carriage(p, f, i);
        rows.push({
          key: name + ".sole",
          owner: name + ".shoe",
          at: pad,
          angle: a,
          contract: "landing",
        });
      }
  }
  return rows;
}
/** @param patch - Sparse pins. @returns All actual attachment frames in
 * metres, ready to align a detached Core Ship with another carrier. */
export function lucrehulkAnchors(patch: Partial<P> = {}) {
  const p = decodeLucrehulkParameters(patch);
  return anchors(p).map((a) => ({
    id: a.key,
    position: mul(a.at, p.diameter / 1000),
    rotation: yaw(a.angle),
    contract: ports[a.contract],
  }));
}
/** @param p - Sealed pose controls. @returns Indexed ownership with local
 * poses, stable ports and coarse kinematic volumes. Collision leaves the
 * radial approach and both curved bay interiors clear; it is not optical truth. */
export function lucrehulkConstruction(p: P): AssetConstruction {
  const all = drawing(p),
    f = frame(p),
    k = p.diameter / 1000;
  const origins = new Map(all.map((o) => [o.name, o.centre]));
  const metric = (v: Vec3) => mul(v, k);
  const local = (v: Vec3, parent?: string, angle = 0) => {
    const c = parent ? origins.get(parent) : ([0, 0, 0] as const);
    if (!c) throw Error("Lost Lucrehulk owner");
    return { position: metric(sub(v, c)), rotation: yaw(angle) };
  };
  const attachments: AttachmentPort[] = anchors(p).map((a) => ({
    id: id(a.key),
    part: id(a.owner),
    pose: local(a.at, a.owner, a.angle),
    contract: ports[a.contract],
    version: 1,
    tolerance: 0.002,
    required: true,
  }));
  const colliders: ColliderRecipe[] = [];
  const box = (owner: string, label: string, v: Vec3, span: Vec3, angle = 0) =>
    colliders.push({
      id: id(owner + "." + label),
      part: id(owner),
      pose: local(v, owner, angle),
      shape: { kind: "box", size: metric(span) },
      response: "solid",
    });
  if (p.ring) {
    const { middle: r, w, y } = f;
    for (const sign of sides) {
      const side = sign < 0 ? "port" : "starboard";
      // Wedge proxies have nominal tangent widths at the outer radius of
      // each band. Cut the eye out explicitly, not just a visual decal.
      for (const segment of [0, 1]) {
        const begin = f.a + segment * f.ang,
          span = segment ? Math.PI - begin : f.ang,
          n = segment ? 21 : 10;
        for (let j = 0; j < n; j++) {
          const theta = sign * (begin + ((j + 0.5) * span) / n),
            suffix = side + String(segment) + "x" + String(j);
          const band = (owner: string, b: number, e: number, lo: number, hi: number) =>
            box(
              owner,
              suffix,
              at(theta, (b + e) / 2, (lo + hi) / 2),
              [2 * e * Math.tan(span / (2 * n)), hi - lo, e - b],
              theta,
            );
          if (segment) band("carrier", p.inner, 500, -f.h, f.h);
          else {
            const bay = side + ".hangar.";
            band(bay + "inner", p.inner, r - w - 1, -f.h, f.h);
            band(bay + "outer", r + w + 1, 500, -f.h, f.h);
            band(bay + "deck", r - w - 1, r + w + 1, -f.h, -y);
            band(bay + "ceiling", r - w - 1, r + w + 1, y, f.h);
          }
        }
      }
    }
    box("stern", "drives", [0, 0, -494], [247, 114, 138]);
    box(
      "arm",
      "stem",
      [0, 0, -(f.arm + p.inner) / 2],
      [p.sockets * 0.55, p.sockets * 0.55, p.inner - f.arm],
    );
  }
  if (p.core) {
    colliders.push({
      id: id("core.body"),
      part: id("core"),
      pose: local([0, f.drop, 0], "core"),
      shape: { kind: "sphere", radius: p.radius * k },
      response: "solid",
    });
    if (p.gear)
      for (let i = 0; i < p.legs; i++) {
        const { pad, width, id: name, a } = carriage(p, f, i);
        box(
          name + ".shoe",
          "contact",
          [pad[0], pad[1] + p.radius * 0.008, pad[2]],
          [width, p.radius * 0.016, p.radius * 0.102],
          a,
        );
      }
  }
  const extent = p.ring ? 505 : 221;
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: {
      min: metric([-extent, f.drop - 221, p.ring ? -570 : -221]),
      max: metric([extent, 246, extent]),
    },
    parts: all.map((o) => ({
      id: id(o.name),
      type: kind(o.role),
      ...(o.parent ? { parent: id(o.parent) } : {}),
      pose: local(o.centre, o.parent),
    })),
    slots: all.map((o) => ({
      id: id(o.name + "." + o.coat),
      part: id(o.name),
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
      deviation: k * (level === 0 ? 0 : level === 1 ? 8 : 34),
      ports: attachments.map((a) => a.id),
      exactParts: all.filter((o) => level <= o.through).map((o) => id(o.name)),
    })),
  };
}
