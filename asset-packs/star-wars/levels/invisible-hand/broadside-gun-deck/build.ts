import {
  composePoses,
  rotateVector,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildBroadsideProp,
  type BroadsidePropEdits,
} from "../../../props/invisible-hand/broadside-deck";
import { fixed, LevelAssembly } from "../../shared/assembly";
import { modulePort, hasFloorContact, attestFloor } from "../contact";
import { buildTransferRun } from "../transfer-corridors";
import { verifyRouteJoin } from "../observation-route/placement";
import { key } from "./identity";
import { admit, planBroadsideGunDeck, type BroadsideEdits, type Detail } from "./plan";
import { underSoffit, metalChart } from "./stock";
import { broadsideBay } from "./window";
import { broadsideFloor, broadsideInterior, broadsideEnd, broadsideRoof } from "./lining";

/** The host measures full, intact streams, not just the visible cutaway. */
export const broadsideBudget = {
  maxTriangles: 288000,
  maxBytes: 38 * 1024 * 1024,
  maxDraws: 588,
  maxRecords: 39000,
};
type Fitting = ReturnType<typeof buildBroadsideProp>;
type Place = { readonly id: string; readonly pose: LocalPose; readonly part: Fitting };
type Solid = ReturnType<ReturnType<typeof broadsideFloor>["finish"]>;
export interface BroadsideOptions {
  /** Every child model still resolves its own narrow scalar domain. */
  readonly station?: BroadsidePropEdits;
  readonly festoon?: BroadsidePropEdits;
  readonly storage?: BroadsidePropEdits;
  readonly loose?: BroadsidePropEdits;
}
const move = (position: Vec3): LocalPose => ({ ...fixed, position });
const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const forward: Vec3 = [0, 0, 1];
/** Resolve child-relative sockets, then compare the two *actual* faces.
 * The deck contract aligns frames; the vertical and side seats oppose.
 * Preserve complete identifiers in the public mate list after assembly. */
function mate(
  host: AttachmentPort,
  a: LocalPose,
  child: AttachmentPort,
  b: LocalPose,
  aligned = false,
) {
  const first = composePoses(a, host.pose),
    second = composePoses(b, child.pose);
  const u = rotateVector(forward, first.rotation),
    v = rotateVector(forward, second.rotation);
  if (
    host.contract !== child.contract ||
    host.version !== child.version ||
    Math.hypot(...minus(first.position, second.position)) >
      Math.min(host.tolerance, child.tolerance) ||
    Math.hypot(...(aligned ? minus(u, v) : plus(u, v))) > 1e-6
  )
    throw RangeError("Mismatched broadside art socket");
  return first.position;
}
function socket(part: Fitting, name: string) {
  const p = part.construction.attachments.find((s) => s.id === name);
  if (!p) throw RangeError("Missing deck art port " + name);
  return modulePort(part.construction, p);
}
/** Attach directly to verified horizontal support, not a render mesh's
 * minimum point. This works for multiple feet and a central cluster datum. */
function attestBase(floor: Solid, at: Place) {
  const host = floor.construction.attachments.find((a) => a.id === at.id);
  if (!host) throw Error("Missing floor occurrence");
  const port = modulePort(at.part.construction, at.part.mount);
  mate(host, fixed, port, at.pose, true);
  attestFloor(floor.contact, at.part.construction, at.pose);
}
/** Conservative reservations for standing and rested objects in one local
 * bay. Each kept box is also bounded away from the native access aisle. */
function reserve(
  candidate: Place,
  others: readonly Place[],
  aisle: number,
  w: number,
  pitch: number,
) {
  // Resolve the four horizontal corners of each edited bay item once.
  // A yawed loose case may occupy more width than the same item in storage.
  const box = (q: Place) => {
    const { min, max } = q.part.bounds;
    const corners = [min, max, [min[0], 0, max[2]], [max[0], 0, min[2]]] as const;
    const c = corners.map((v) => plus(rotateVector(v, q.pose.rotation), q.pose.position));
    const xs = c.map((v) => v[0]),
      zs = c.map((v) => v[2]);
    return {
      lo: [Math.min(...xs), min[1] + q.pose.position[1], Math.min(...zs)],
      hi: [Math.max(...xs), max[1] + q.pose.position[1], Math.max(...zs)],
    } as const;
  };
  const a = box(candidate);
  if (
    a.lo[0] < -w / 2 + 0.58 ||
    a.hi[0] > aisle - 0.15 ||
    a.lo[2] < -pitch / 2 + 0.31 ||
    a.hi[2] > pitch / 2 - 0.31 ||
    Math.abs(a.lo[1]) > 0.0001
  )
    throw RangeError("Broadside art exceeds clear bay: " + candidate.id);
  for (const other of others) {
    const b = box(other);
    if (a.hi[0] > b.lo[0] && a.lo[0] < b.hi[0] && a.hi[2] > b.lo[2] && a.lo[2] < b.hi[2])
      throw RangeError("Broadside art intersects " + other.id);
  }
}
/** A standalone glazed module, including its backing and physical pane.
 * This builder neither creates an imaginary portal nor borrows a full scene. */
export function buildBroadsideWindow(lod: Detail = 0, edits: BroadsideEdits = {}) {
  const c = admit(edits),
    m = broadsideBay(c).finish(c, lod, metalChart(c, lod));
  return {
    ...m,
    bounds: m.construction.bounds,
    facts: { "Window pitch": c.pitch, "Glazing opacity": c.tint, LOD: lod },
  };
}

/** Assemble from one prepared template per distinct child. LevelAssembly
 * rebases identities and copies positions per instance. A different lighting
 * cut, camera or LOD cannot change where the corridor or the clear aisle is. */
export async function buildBroadsideGunDeck(
  lod: Detail = 0,
  edits: BroadsideEdits = {},
  art: BroadsideOptions = {},
) {
  const plan = planBroadsideGunDeck(edits),
    { c, length, aisle } = plan,
    grain = metalChart(c, lod);
  const full = new LevelAssembly({
    label: "Broadside",
    path: "/broadside",
    budget: broadsideBudget,
    fixedReason: key("staticProp"),
    accuracy: "conservative",
  });
  const floor = broadsideFloor(c),
    roof = broadsideRoof(c);
  const all: Place[] = [];
  const dock = (part: Fitting, id: string, x: number, z: number, yaw = 0) => {
    const pose: LocalPose = {
      position: [x, 0, z],
      rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
    };
    const placed = { id, part, pose };
    reserve(placed, all, aisle[0], c.width, c.pitch);
    floor.host(id, pose.position, pose);
    all.push(placed);
    return placed;
  };
  const finish = { fill: c.fill, gloss: c.gloss, wear: c.wear, glow: c.gain };
  const fitting = (...args: Parameters<typeof buildBroadsideProp>): Fitting => {
    const part = buildBroadsideProp(...args);
    return c.wear > 0 ? { ...part, meshes: part.meshes.map((m) => underSoffit(m, grain)) } : part;
  };
  const display = c.stations
    ? dock(
        fitting("station", lod, {
          ...finish,
          breadth: c.breadth,
          crownHeight: c.crown,
          enamel: c.display,
          ...art.station,
        }),
        "display",
        c.seatX,
        0,
      )
    : undefined;
  // A short fit chain: real shroud marker → curved strip → overhead plane.
  // The upper socket is measured after all source overrides; a bad fit fails
  // explicitly rather than stretching a finished mesh or floating a collar.
  let chain: Place | undefined;
  let brow: Vec3 | undefined, upper: Vec3 | undefined;
  if (display && c.lights) {
    const source = socket(display.part, "ornament");
    const first = composePoses(display.pose, source.pose).position;
    const strip = fitting("festoon", lod, {
      ...finish,
      rise: Number((c.height - first[1]).toFixed(2)),
      run: c.runout,
      modules: c.markers,
      crimson: c.red,
      ...art.festoon,
    });
    const start = socket(strip, "start"),
      top = socket(strip, "top"),
      pose = move(minus(first, start.pose.position));
    brow = mate(source, display.pose, start, pose);
    const landing = composePoses(pose, top.pose).position;
    if (landing[0] + 0.47 >= c.width / 2 - 1.26)
      throw RangeError("Strip intersects the inboard wall");
    upper = mate(roof.host("festoon", [landing[0], c.height, landing[2]]), fixed, top, pose);
    chain = { id: "strip", part: strip, pose };
  }
  const clearZ = display?.part.bounds.max[2] ?? 2.45;
  if (c.racks) {
    const bank = fitting("canisters", lod, {
      ...finish,
      columns: c.columns,
      rows: c.rows,
      tiers: c.stack,
      enamel: c.casePaint,
      ...art.storage,
    });
    const z = (clearZ + c.pitch / 2 - 0.42) / 2;
    if (bank.bounds.max[1] > c.height - 2.15) throw RangeError("Stack reaches the upper rib");
    dock(bank, "rack", -c.width / 2 + 3.07, z);
  }
  if (c.loose) {
    const single = fitting("canisters", lod, {
      ...finish,
      columns: 1,
      rows: 1,
      tiers: 1,
      horizontal: true,
      height: 1.88,
      radius: 0.298,
      enamel: c.casePaint,
      ...art.loose,
    });
    const x = aisle[0] - 1.37,
      z = (clearZ + c.pitch / 2 - 0.46) / 2;
    const sites = [
      [x, z],
      [x, -z],
      [x - 2.66, -z - 0.21],
    ] as const;
    for (const [i, [u, v]] of sites.slice(0, c.loose).entries())
      dock(
        single,
        "case" + String(i),
        u,
        v,
        (([1, -0.79, 0.52][i] ?? 0) * c.scatter * Math.PI) / 180,
      );
  }
  const ground = floor.finish(c, lod, grain),
    cover = roof.finish(c, lod, grain);
  for (const a of all) attestBase(ground, a);
  if (upper && !hasFloorContact(cover.contact, upper)) throw Error("Missing real soffit contact");
  const window = broadsideBay(c).finish(c, lod, grain);
  const wall = broadsideInterior(c).finish(c, lod, grain);
  const hide = () => false;
  const joins: { host: string; child: string; at: Vec3 }[] = [];
  for (const { id, z } of plan.bays) {
    const pose = move([0, 0, z]);
    full.append(id + ".apron", pose, ground);
    full.append(id + ".glass", pose, window);
    full.append(id + ".ceiling", pose, cover, undefined, hide);
    full.append(id + ".partition", pose, wall, undefined, hide);
    for (const prop of all) {
      const fitted = composePoses(pose, prop.pose);
      full.append(id + "." + prop.id, fitted, prop.part);
      joins.push({
        host: id + ".apron." + prop.id,
        child: id + "." + prop.id + ".deck",
        at: fitted.position,
      });
    }
    if (chain && brow && upper) {
      full.append(id + ".lights", composePoses(pose, chain.pose), chain.part);
      joins.push(
        {
          host: id + ".display.ornament",
          child: id + ".lights.start",
          at: plus(brow, pose.position),
        },
        {
          host: id + ".ceiling.festoon",
          child: id + ".lights.top",
          at: plus(upper, pose.position),
        },
      );
    }
  }
  full.append("access", move([0, 0, -length / 2]), broadsideEnd(plan, true).finish(c, lod, grain));
  full.append(
    "end",
    move([0, 0, length / 2]),
    broadsideEnd(plan, false).finish(c, lod, grain),
    undefined,
    hide,
  );
  const link = c.approach ? await buildTransferRun(plan.run, lod, { cutaway: false }) : undefined;
  const joint = link
    ? verifyRouteJoin("broadside", plan.socket, link.run, 0, plan.port, link.construction)
    : undefined;
  if (link) full.append("transfer", fixed, link);
  const built = full.finish(lod, c.cutaway);
  const native = built.construction.attachments.find((p) => p.id === "access.passage");
  if (!native) throw Error("Lost native portal");
  const port = modulePort(built.construction, native);
  if (Math.hypot(...minus(port.pose.position, plan.socket.at)) > port.tolerance)
    throw Error("Incorrect station entrance pose");
  return {
    ...built,
    plan,
    socket: plan.socket,
    port,
    joint,
    joins,
    exit: link?.exit ?? plan.socket,
    facts: {
      "Glazed bays": plan.bays.length,
      "Armoured displays": display ? plan.bays.length : 0,
      "Suspended strips": chain ? plan.bays.length : 0,
      "Installed art joins": joins.length,
      "Open Levels mouths": 1,
      "Transfer passage": link ? 1 : 0,
      "Intact triangles": built.triangles,
      LOD: lod,
    },
  };
}
