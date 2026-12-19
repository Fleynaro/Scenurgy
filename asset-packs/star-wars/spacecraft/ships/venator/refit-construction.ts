import type {
  AssetConstruction,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { metres } from "../cruiser/mesh";
import { drives } from "./drives";
import { section } from "./loft";
import { waistRise } from "./refit-profile";
import { slots } from "./materials";
import {
  mountedAft,
  pairedBridgeDatum,
  pairedBridgeMount,
  sideHangarMount,
  venatorDatums,
  venatorMounts,
  venatorSockets,
  waistBack,
} from "./mounts";
import { leafEdge, takeUp, upperStations, well } from "./refit-deck";
import type { VenatorRefitParameters } from "./refit-parameters";
import { local, refitParts, socketNames } from "./refit-skin";
import { bellyY, dock, pocketY, trench } from "./ventral";

/** Inside the ordinary 50k-triangle Models lease, even with both leaves fully
 * detailed. Three XYZ/normal pairs and three 16-bit indices cost <= 78 B/face. */
export const refitLimits = [
  { maxTriangles: 49000, maxBytes: 3822000, deviation: 0 },
  { maxTriangles: 15500, maxBytes: 1209000, deviation: 4 },
  { maxTriangles: 5000, maxBytes: 390000, deviation: 24 },
] as const;
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param p - Fully admitted drawing. @returns Contact approximations in the
 * ship frame. Leave the room stock clear even when the rendered proxy changes
 * LOD; the selected model residency cannot mutate a physical opening.
 */
function contacts(p: VenatorRefitParameters): ColliderRecipe[] {
  const result: ColliderRecipe[] = [];
  const box = (part: string, name: string, min: Vec3, max: Vec3) => {
    const [x, y, z] = min,
      [a, b, c] = max;
    result.push({
      id: local(part + "." + name),
      part: local(part),
      response: "solid",
      shape: { kind: "box", size: metres(p, [a - x, b - y, c - z]) },
      pose: {
        position: metres(p, [(a + x) / 2, (b + y) / 2, (c + z) / 2]),
        rotation: origin.rotation,
      },
    });
  };
  const [, floorY] = venatorDatums.main;
  const [aftX, aftY, aftZ] = mountedAft;
  const { width: aftWidth, depth: aftDepth, height: aftHeight } = venatorSockets.aft;
  const edge = leafEdge(p.bayOpening);
  const portFitted = p.reservePortHangar === true;
  const starboardFitted = p.includeInteriors || p.reserveSideHangar === true;
  // Split at all real interfaces before generating any proxy. A whole-hull
  // solid, even if invisible, would block both entrances and the open bay.
  const stations = Array.from(
    new Set([
      ...upperStations,
      dock.back,
      dock.front,
      trench.back,
      trench.front,
      aftZ - aftWidth / 2,
      aftZ + aftWidth / 2,
      aftZ - venatorSockets.aft.clearWidth / 2,
      aftZ + venatorSockets.aft.clearWidth / 2,
    ]),
  ).sort((a, b) => a - b);
  for (const [i, z] of stations.entries()) {
    const f = stations[i + 1];
    if (f === undefined) break;
    const s = (z + f) / 2;
    const [, w, r, h, e] = section(s);
    // The hat remains exactly as thin as before; the *side wall* grows
    // upwards. Never scale the room/clear opening with the upper rail.
    const crown = e + waistRise(s);
    const pocket =
      s > dock.back && s < dock.front
        ? dock
        : s > trench.back && s < trench.front
          ? trench
          : undefined;
    const bottom = pocket ? pocketY(pocket, p.ventralRecess) : bellyY(s);
    const fore = s > well.back && s < well.front;
    const lateral = (portFitted || starboardFitted) && Math.abs(s - aftZ) < aftWidth / 2;
    const key = "station" + String(i);
    // Match the room's physical floor base 0.24 m below the usable landing surface.
    const low = lateral ? aftY - 0.24 : floorY - (p.includeInteriors ? 0.24 : 0);
    box("hull", key, [-w, bottom, z], [w, fore || lateral ? low : h, f]);
    if (lateral) {
      const inset = aftX - aftDepth / 2;
      // Only the occupied side voids cut into the centre section. Preserve the
      // central web between them; it also separates independently damaged bays.
      const portBack = portFitted ? -inset : -w;
      const starboardBack = starboardFitted ? inset : w;
      box("hull", "back" + key, [portBack, low, z], [starboardBack, h, f]);
      if (portFitted) box("hull", "portTop" + key, [-w, aftY + aftHeight, z], [portBack, h, f]);
      if (starboardFitted)
        box("hull", "top" + key, [starboardBack, aftY + aftHeight, z], [w, h, f]);
    }
    for (const sign of [-1, 1]) {
      const part = sign < 0 ? "portWing" : "starboardWing";
      const inset = fore ? Math.max(w, venatorSockets.main.width / 2) : w;
      const side = (owner: string, id: string, x: number, X: number, y: number, Y: number) => {
        box(owner, id, [sign < 0 ? -X : x, y, z], [sign < 0 ? -x : X, Y, f]);
      };
      if (lateral && (sign > 0 ? starboardFitted : portFitted)) {
        side(part, "lower" + key, w, r, -e, low);
        side(part, "upper" + key, w, r, aftY + aftHeight, crown);
      } else if (Math.abs(s - aftZ) < venatorSockets.aft.clearWidth / 2) {
        // An unfitted shell still has an empty shallow reveal. Actual room
        // clearance above extends through the wing to the inboard crew bulkhead.
        side(part, key, inset, waistBack, -e, crown);
        side(part, "sill" + key, waistBack, r, -e, aftY);
        side(part, "lintel" + key, waistBack, r, aftY + venatorSockets.aft.clearHeight, crown);
      } else {
        side(part, key, inset, r, -e, crown);
      }
      if (!fore) continue;
      // Match the authored initial pose at the same interfaces as the mesh.
      // These construction proxies are not a live collision simulation.
      const lock = edge + takeUp.shoe;
      const track = sign < 0 ? "portGallery" : "starboardGallery";
      side(sign < 0 ? "portLeaf" : "starboardLeaf", key, edge, lock, h, h + 4);
      side(sign < 0 ? "portRoll" : "starboardRoll", key, lock, takeUp.drum, h, h + 4);
      side(track, "rail" + key, takeUp.drum, w, h, h + 4);
      const shoulder = p.includeInteriors ? venatorSockets.main.width / 2 : well.lip;
      if (w > shoulder)
        side(sign < 0 ? "portGallery" : "starboardGallery", key, shoulder, w, low, h);
    }
  }
  const elevation = (y: number) => 44 + ((y - 44) * p.bridgeHeight) / 100;
  box("bridge", "base", [-53, 44, -299], [53, elevation(66), -105]);
  for (const s of [-1, 1]) {
    const cx = s * 24;
    box(
      s < 0 ? "portPylon" : "starboardPylon",
      "shaft",
      [cx - 10, elevation(66), -245],
      [cx + 10, elevation(151), -197],
    );
    const part = s < 0 ? "portPod" : "starboardPod";
    const paired = p.includeInteriors && p.pairedBridge === true;
    const aftLimit = paired
      ? pairedBridgeDatum.aftLimit
      : p.includeInteriors && s > 0
        ? venatorDatums.bridge[2] - venatorSockets.bridge.depth / 2
        : -146;
    box(part, "stock", [cx - 14, elevation(156), -274], [cx + 14, elevation(168), aftLimit]);
    if (paired) {
      // The room's measured floor minus its deepest well is Y=157.27 and
      // its projector crown reaches Y=164.36 in drawing space. Exterior
      // stock is above/below those limits, not a solid proxy for the room.
      box(part, "crown", [cx - 12, elevation(165.3), aftLimit], [cx + 12, elevation(168), -146.45]);
      box(part, "foot", [cx - 12, elevation(156), aftLimit], [cx + 12, elevation(156.7), -146.45]);
    } else if (p.includeInteriors && s > 0) {
      // Leave clearance for the raised floor and lower console recesses,
      // not simply a rectangular hole at the glass surface.
      box(part, "crown", [cx - 11, elevation(165.2), aftLimit], [cx + 11, elevation(168), -146]);
      box(part, "foot", [cx - 11, elevation(156), aftLimit], [cx + 11, elevation(157.5), -146]);
    }
  }
  box("sternYoke", "tail", [-19, -8, -470], [19, 28, -355]);
  for (const [i, d] of drives.entries()) {
    const r = d.radius * 0.85;
    box("engines", "bell" + String(i), [d.x - r, d.y - r, d.end], [d.x + r, d.y + r, -355]);
  }
  return result;
}

/** @param p - Physical carrier. @returns Named local installation frames.
 * A floor-centre datum specifies registration, not an unbounded free-space
 * promise. The downward docking port meets the recessed docking ceiling.
 */
function attachments(p: VenatorRefitParameters): AttachmentPort[] {
  const ports: AttachmentPort[] = [
    {
      id: local("dock"),
      part: local("dockCeiling"),
      contract: starKey("ventralDock"),
      version: 1,
      pose: {
        position: metres(p, [0, pocketY(dock, p.ventralRecess), (dock.front + dock.back) / 2]),
        rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
      },
      required: true,
      tolerance: 0.001,
    },
  ];
  const mounts = venatorMounts(p);
  for (const name of ["main", "aft", "bridge"] as const) {
    if (!p.includeInteriors && !(name === "aft" && p.reserveSideHangar)) continue;
    const { position, yaw } =
      name === "bridge" && p.pairedBridge ? pairedBridgeMount(p, 1) : mounts[name];
    ports.push({
      id: local(name + "Mount"),
      part: local(name === "main" ? "hangar" : name === "aft" ? "waistFrame" : "starboardPod"),
      contract: starKey(socketNames[name]),
      version: 1,
      required: true,
      tolerance: 0.001,
      pose: {
        position,
        rotation:
          yaw === 180
            ? [0, 1, 0, 0]
            : yaw === 90
              ? [0, Math.SQRT1_2, 0, Math.SQRT1_2]
              : origin.rotation,
      },
    });
  }
  if (p.reservePortHangar) {
    ports.push({
      id: local("portAftMount"),
      part: local("portWaistFrame"),
      contract: starKey(socketNames.aft),
      version: 1,
      required: true,
      tolerance: 0.001,
      pose: {
        position: sideHangarMount(p, -1).position,
        rotation: [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
      },
    });
  }
  if (p.includeInteriors && p.pairedBridge) {
    ports.push({
      id: local("portBridgeMount"),
      part: local("portPod"),
      contract: starKey(socketNames.bridge),
      version: 1,
      required: true,
      tolerance: 0.001,
      pose: { position: pairedBridgeMount(p, -1).position, rotation: [0, 1, 0, 0] },
    });
  }
  return ports;
}

/** @param p - Complete assembly. @returns Stable semantic ranges, bilateral
 * door contacts, floor interface datums and physical exterior limits. */
export function refitConstruction(p: VenatorRefitParameters): AssetConstruction {
  const ports = attachments(p);
  const envelope = slots(p).filter((s) => s.part === "hull");
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    // The lower drive lips, not a protruding docking block, now set the
    // low point. Leave a small tessellation margin below their -47.5 reach.
    bounds: {
      min: metres(p, [-241, -50, -500]),
      max: metres(p, [241, 44 + (131 * p.bridgeHeight) / 100, 500]),
    },
    parts: refitParts.map(({ id, type, parent }) => ({
      id: local(id),
      type: starKey(type),
      pose: origin,
      ...(parent ? { parent: local(parent) } : {}),
    })),
    slots: refitParts.flatMap(({ id }) =>
      envelope.map((slot) => ({
        ...slot,
        part: local(id),
        id: local(id + slot.id.slice(slot.part.length)),
      })),
    ),
    attachments: ports,
    supports: [],
    colliders: contacts(p),
    body: { kind: "kinematic" },
    fracture: { kind: "none", reason: starKey("rigidExterior") },
    lods: refitLimits.map((limit, level) => ({
      ...limit,
      level,
      // At fleet distance the bank's fascia and flange details are omitted.
      // Its eight shafts, central spine and turret proxy owners remain individually addressable.
      exactParts: refitParts.filter((c) => level < 2 || c.id !== "engines").map((c) => local(c.id)),
      ports: ports.map((c) => c.id),
      deviation:
        ((limit.deviation * p.length) / 1000) * Math.max(1, p.beam / 100, p.bridgeHeight / 100),
    })),
  };
}
