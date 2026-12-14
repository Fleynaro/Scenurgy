import type {
  AssetConstruction,
  AttachmentPort,
  SupportPort,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { slot, type Aircraft, type V } from "./mesh";
import { key } from "./parameters";
import { finishID, stock } from "./materials";

/** @param id - Path composed in the fabricator. @returns Checked local identity. */
const local = (id: string) => parseLocalId(id, "/aircraft/parts");
const zero: V = [0, 0, 0];
/** @param at - Child origin in metres. @param base - Parent datum in the
 * same parallel frame. @param axis - Joint direction, defaults to +Z.
 * @returns A relative pose. For unit vectors A and B the shortest-arc
 * quaternion is normalize([A cross B,1+A dot B]). For antiparallel
 * directions any perpendicular half-turn works. Choose +X consistently. */
function pose(at: V, base: V, axis: V = [0, 0, 1]): LocalPose {
  const [x, y, z] = axis,
    scalar = Math.hypot(x, y, z) + z,
    n = Math.hypot(x, y, scalar);
  if (!Math.hypot(...axis)) throw Error("Empty aircraft interface axis");
  return {
    position: [at[0] - base[0], at[1] - base[1], at[2] - base[2]],
    rotation: n < 1e-12 ? [1, 0, 0, 0] : [-y / n, x / n, 0, scalar / n],
  };
}
/** @param level - Requested worker recipe. @returns Per-airframe lease.
 * The count pass independently enforces the host's smaller triangle and
 * allocation leases before allocating any vertex streams. */
export const triangleLimit = (level: number) =>
  level === 0 ? 250000 : level === 1 ? 125000 : 55000;

/** @param a - Job-local aircraft inventory. @returns Logical facts and
 * mechanical frames only. No LOD job or material lookup mutates this data.
 * The root is the analytic shell centre. All child frames keep the common
 * fabrication axes while ports provide the local movement directions. */
export function construction(a: Aircraft): AssetConstruction {
  const { p, d } = a,
    datums = new Map(a.parts.map((part) => [part.id, part.at]));
  /** @param id - Required parent or owner. @returns Its absolute datum. */
  const datum = (id: string) => {
    const v = datums.get(id);
    if (!v) throw Error("Unbound aircraft part " + id);
    return v;
  };
  const parts = a.parts.map((part) => {
    const i = part.id.lastIndexOf("."),
      parent = part.id === "body" ? undefined : i < 0 ? "body" : part.id.slice(0, i);
    return {
      id: local(part.id),
      type: key(part.type),
      pose: pose(part.at, parent ? datum(parent) : zero),
      ...(parent ? { parent: local(parent) } : {}),
    };
  });
  const slots = a.parts.flatMap((part) =>
    Array.from(new Set(part.paints), (paint) => ({
      id: slot(part.id, paint),
      part: local(part.id),
      substance: key(stock(p, paint)),
      appearance: finishID(paint),
      optical:
        paint === "glass"
          ? { kind: "transmissive" as const, transmittance: 1 - p.tint / 100 }
          : { kind: "opaque" as const },
    })),
  );
  const attachments: AttachmentPort[] = [],
    supports: SupportPort[] = [];
  const grounded = Math.max(
    1,
    a.joints.filter((j) => j.kind === "support" && j.at[1] === 0).length,
  );
  for (const { id, at, axis, kind } of a.joints) {
    // The cabin floor supplies support. Only the external feet demand it.
    // The area rule is an artistic planning allowance and never a weight
    // certificate. Keep nominal load invariant across split wheel sets.
    const floor = kind === "support" && at[1] > 0;
    const port = {
      id: local(id + "." + kind),
      part: local(id),
      version: 1,
      pose: pose(at, datum(id), axis),
      contract: key(floor ? "cabinFloor" : kind),
      required: kind === "support" && !floor,
      tolerance: 0.001,
    };
    if (kind === "support")
      supports.push({
        ...port,
        mode: floor ? "supports" : "requiresSupport",
        loadNewtons: floor
          ? Math.max(1, p.length * p.width * 900)
          : Math.max(1, (p.length * p.width * 2200) / grounded),
      });
    else attachments.push(port);
  }
  // Start with the body stock. For each real assembly reserve its largest
  // unresolved reach beyond its declared pivot. This covers extreme sweep,
  // folded tips, blades and open ramps without preparing three render jobs.
  const span = p.span / 2,
    reach = Math.max(
      p.width,
      p.height,
      p.length * 0.35,
      p.wingLayout === "none" ? 0 : span * 0.42,
      p.propulsion === "none" ? 0 : Math.max(p.engineLength, p.propDiameter),
      p.family === "rotorcraft" ? p.rotorDiameter * 0.6 : 0,
      p.family === "multirotor" || p.family === "tiltrotor" ? p.liftDiameter * 0.7 : 0,
    );
  const lo: [number, number, number] = [-d.r, 0, d.tail],
    hi: [number, number, number] = [d.r, d.cy + d.h, d.nose];
  const reserve = (point: V, pad: number) => {
    for (const i of [0, 1, 2] as const) {
      lo[i] = Math.min(lo[i], point[i] - pad);
      hi[i] = Math.max(hi[i], point[i] + pad);
    }
  };
  for (const part of a.parts) reserve(part.at, reach);
  if (p.wingLayout !== "none")
    for (const s of [0, p.crankStation / 100, 1]) {
      const w = d.wing(s);
      for (const side of [-1, 1]) {
        reserve([side * w.x, w.y, w.z], reach);
        reserve([side * w.x, w.y, w.z - w.chord], reach);
      }
    }
  // The aft sweep of a tall fin can exceed the fuselage half-length.
  // Reserve the signed projection at its free end as well as the root.
  if (p.tailType !== "none") {
    const rise = (p.height * p.finHeight) / 100,
      run = rise * Math.tan((p.finSweep * Math.PI) / 180);
    reserve([0, d.cy + d.h + rise, d.z(p.finStation / 100) - run], reach);
  }
  const ports = [...supports, ...attachments].map((port) => port.id);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: lo, max: hi },
    parts,
    slots,
    attachments,
    supports,
    colliders: a.proxies.map(({ id, at, size }) => ({
      id: local(id + ".proxy"),
      part: local(id),
      response: "solid",
      shape: { kind: "box", size },
      pose: pose(at, datum(id)),
    })),
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: key("rigidAirframe") },
    lods: [0, 1, 2].map((level) => ({
      level,
      ports,
      exactParts: a.parts.filter((part) => part.last >= level).map((part) => local(part.id)),
      maxTriangles: triangleLimit(level),
      maxBytes: Math.min(16 * 1024 * 1024, 84 * triangleLimit(level)),
      deviation: level === 0 ? 0 : Math.max(p.height, reach) * (level === 1 ? 0.5 : 1),
    })),
  };
}
