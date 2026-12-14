import { buildModule } from "@scenurgy/levels-pack";
import { buildCommandBridgeScene } from "../command-bridge/scene";
import { buildEscapePodScene } from "../escape-pod-gallery/scene";
import { escapePodModel } from "../escape-pod-gallery/scene/motion";
import { buildGeneralsQuarters } from "../generals-quarters";
import { buildMainHangarScene } from "../main-hangar-scene";
import { upright } from "../main-hangar-scene/placement";
import { buildExpressTurbolift } from "../turbolift-shaft";
import { expressTravelModel } from "../turbolift-shaft/motion";
import { planTransferJunction, type Detail } from "../transfer-corridors";
import { cut } from "../transfer-corridors/assembly";
import { DeckAssembly } from "./assembly";
import { deckView, bridgeView } from "./survey";
import { readShipControls, type ShipLayoutControls } from "./controls";
import { meet, placeRun, type Door } from "./frames";

const quarter = Math.PI / 2;
type Sign = -1 | 1;

/** @param deck - Single assembly writer. @param doors - The four fitted
 * walk-up mouths; local flight gate remains a separate transverse boundary.
 * @param sign - +1 for fore, −1 for aft. @returns The longitudinal outlet
 * of a three-way crossing, linked to the actual hangar via BOTH side paths.
 *
 * Centreline constraints solve from the door faces, not the hangar extents.
 * Each horizontal quarter-circle consumes exactly R on each axis, irrespective
 * of tessellation. Move the crossing laterally to change the two cross-runs
 * without deforming the independently manufactured corners or leading bays. */
async function crossDeck(deck: DeckAssembly, doors: readonly Door[], sign: Sign) {
  const c = deck.c;
  const approach = sign === 1 ? c.foreApproach : c.aftApproach;
  const radius = sign === 1 ? c.foreRadius : c.aftRadius;
  const x = sign === 1 ? c.foreOffset : c.aftOffset;
  const name = sign === 1 ? "fore" : "aft";
  const face = doors.filter((d) => sign * d.socket.at[2] > 0);
  if (face.length !== 2 || !face[0]) throw RangeError("Expected paired " + name + " hangar doors");
  const [, y, z] = face[0].socket.at;
  const at = upright([x, y, z + sign * (approach + radius)], -sign * quarter);
  // Keep the common Levels hub but solve its three neighbours ourselves:
  // the built-in example arms are equal, whereas these lengths are not.
  const plan = planTransferJunction({
    width: c.crewWidth,
    height: c.crewHeight,
    left: false,
    right: true,
    light: c.light,
    wear: c.wear,
    length: 5,
  });
  const hub = await buildModule(plan.cell, 0, c.lod);
  const installed = deck.install(
    name + "-junction",
    {
      ...hub,
      complete: hub.mesh,
      meshes: c.cutaway ? cut(hub.mesh) : hub.mesh,
    },
    at,
  );
  const seats = plan.cell.ports.map(installed);
  const out = seats.find((d) => sign * Math.sin(d.socket.yaw) > 0.9999);
  if (!out) throw RangeError("No axial connection to " + name + " junction");
  for (const side of [-1, 1] as const) {
    const source = face.find((d) => side * d.socket.at[0] > 0);
    const end = seats.find((d) => side * Math.cos(d.socket.yaw) > 0.9999);
    if (!source || !end) throw RangeError("Unpaired hangar shoulder");
    const id = name + (side === 1 ? "-starboard" : "-port");
    const lead = await deck.passage(id + "-approach", source, approach);
    // Starting along +Z and turning inward from +X gives π/2 + π/2
    // = π. Reversing either end or side reverses the signed curvature.
    const bend = await deck.passage(id + "-elbow", lead.next, radius * quarter, 90 * sign * side);
    const reach = side * (bend.exit.at[0] - end.socket.at[0]);
    const cross = await deck.passage(id + "-arm", bend.next, reach, 0, end.socket);
    cross.join(end);
  }
  return out;
}

/** A real bridge entrance anchors the escape gallery. Only after the
 * latter publishes its far end can we determine the bridge's translation.
 * The bridge and pod banks remain separate reusable occurrences, rather
 * than a second, coincident bridge inside the capsule scene. */
async function bow(deck: DeckAssembly, fore: Door, inspectMechanisms: boolean) {
  const c = deck.c;
  const bridge = await buildCommandBridgeScene(c.lod, {
    shell: { spaceView: false, cutaway: false },
  });
  if (!bridge.aft) throw RangeError("Forward bridge requires a rear entry");
  const pods = await buildEscapePodScene(c.lod, {
    entrance: bridge.aft.socket,
    cutaway: c.cutaway,
    corridor: { sealed: false, bays: c.podPairs },
    defaultOpening: c.hatchOpening,
  });
  if (!pods.exit) throw RangeError("Bridge gallery needs through access to the hangar");
  const passage = await deck.passage("bridge-link", fore, c.bridgeLink, 0, pods.exit.socket);
  const pose = meet(pods.exit.socket, passage.exit);
  const bridgeSeat = deck.install(
    "bridge",
    c.cutaway ? { ...bridge, meshes: bridgeView(bridge.complete) } : bridge,
    pose,
  );
  const podControls = inspectMechanisms
    ? escapePodModel(pods, pods).mechanisms?.controls
    : undefined;
  const podSeat = deck.install("pods", pods, pose, podControls);
  passage.join(podSeat(pods.exit.socket));
  deck.connections.push({
    door: bridgeSeat(bridge.aft.socket),
    via: "pods",
    run: placeRun(pods.run, pose),
    end: 0,
  });
  return { bridge: pose.position, hatches: pods.mounts.length };
}

/** @returns Both landing floor datums and the independently fitted upper
 * room. The well is a physical vertical link, not a walkable graph edge:
 * only the occupied landing can open in this static representation. */
async function tower(deck: DeckAssembly, aft: Door, inspectMechanisms: boolean) {
  const c = deck.c;
  const lower = await deck.passage("lower-transfer", aft, c.shaftLink);
  const shaft = await buildExpressTurbolift(
    c.lod,
    {
      cutaway: c.cutaway,
      bays: c.wells,
      deckRise: c.deckRise,
      dockedLevel: c.dockedLevel,
      dockedOpen: c.dockedOpen,
    },
    lower.exit,
  );
  const travel = inspectMechanisms
    ? expressTravelModel(shaft, shaft).mechanisms?.controls
    : undefined;
  const mount = deck.install("shaft", shaft, undefined, travel);
  const bottom = mount(shaft.mouths[0].socket);
  const top = mount(shaft.mouths[1].socket);
  lower.join(bottom);
  if (
    Math.hypot(
      top.socket.at[0] - bottom.socket.at[0],
      top.socket.at[1] - bottom.socket.at[1] - c.deckRise,
      top.socket.at[2] - bottom.socket.at[2],
    ) > 1e-4
  )
    throw RangeError("Express well is not plumb to the requested upper landing");
  const room = await buildGeneralsQuarters(c.lod, {
    stars: false,
    cutaway: c.cutaway,
    approach: false,
    portalX: c.portalX,
  });
  const upper = await deck.passage("upper-transfer", top, c.upperLink, 0, room.plan.socket);
  const pose = meet(room.plan.socket, upper.exit);
  const threshold = deck.install("quarters", room, pose);
  upper.join(threshold(room.plan.socket));
  return {
    quarters: pose.position,
    lower: bottom.socket.at,
    upper: top.socket.at,
    car: { landing: c.dockedLevel, open: c.dockedOpen, motion: "static" as const },
  };
}

/** @param lod - Requested physical-scale representation, 0 near to 2 far.
 * @param edits - Partial designer controls. @returns A ship-local, connected
 * interior with +Z towards the bridge, +Y upwards and the hangar centre at
 * [0,0,0]. No decorative space sphere, actors, exterior hull or World edits. */
export async function buildInvisibleHandLayout(
  lod: Detail = 1,
  edits: Partial<ShipLayoutControls> = {},
  // Only Models mounts preview controls. Static builders retain the same
  // construction, geometry and contact digests without any extra scans.
  inspectMechanisms = false,
) {
  const c = readShipControls(lod, edits);
  const deck = new DeckAssembly(c);
  const hall = await buildMainHangarScene(c.lod, {
    hangar: {
      doorCount: 2,
      beamPairs: c.beamPairs,
      doorWidth: c.crewWidth,
      doorHeight: c.crewHeight,
      spaceView: false,
      cutaway: false,
      flightClosed: c.flightClosed,
    },
    ...(c.parked ? {} : { parking: [] }),
    droids: false,
    equipment: c.equipment,
    equipmentMotion: inspectMechanisms && c.equipmentMotion,
    approach: false,
  });
  // The source room declares crew openings on ±X. A rigid quarter turn
  // maps them onto the ship axis, keeping the wide launch gate broadside.
  const centre = upright([0, 0, 0], -quarter);
  const aboard = deck.install(
    "hangar",
    c.cutaway ? { ...hall, meshes: deckView(hall.complete, c.flightClosed) } : hall,
    centre,
    inspectMechanisms ? hall.mechanisms?.controls : undefined,
  );
  const doors = hall.crewDoors.map((d) => aboard(d.socket));
  const fore = await crossDeck(deck, doors, 1);
  const aft = await crossDeck(deck, doors, -1);
  const front = await bow(deck, fore, inspectMechanisms);
  const rear = await tower(deck, aft, inspectMechanisms);
  const result = deck.finish();
  return {
    ...result,
    ...(inspectMechanisms &&
      hall.motionParents && {
        motionParents: hall.motionParents.map(({ part, parent }) => ({
          part: "hangar." + part,
          parent: "hangar." + parent,
        })),
      }),
    layout: { hangar: centre.position, ...front, ...rear },
    facts: {
      LOD: lod,
      "Fitted modules": result.occurrences.length,
      "Verified Levels seams": result.joins.length,
      "Hangar crew passages": doors.length,
      "Capsule hatches": front.hatches,
      "Vertical rise (m)": c.deckRise,
      "Shaft wells": c.wells,
      "Static car landing": c.dockedLevel,
      "Triangles (intact)": result.triangles,
      "Physical faces": result.contact.length / 9,
      Inspection: c.cutaway ? "Cutaway" : "Intact",
    },
  };
}
