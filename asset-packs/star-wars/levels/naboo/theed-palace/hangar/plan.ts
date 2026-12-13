import {
  matchPassageEndpoint,
  passageAttachment,
  planLevel,
  type LevelIntent,
  type Socket,
} from "@scenurgy/levels-pack";
import type { LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { n1Berth, N1_BERTH_CLEARANCE } from "../../../../spacecraft/ships/naboo-n1-starfighter";
import { royalAnchors } from "../../../../spacecraft/ships/naboo-royal-starship";
import { admit, type HangarControls } from "./controls";
import {
  moduleJoints,
  placed,
  heading,
  joint,
  verifyMate,
  skidMate,
  floorMate,
  matingPose,
  type Joint,
} from "./ports";

/** @param c - Bounded hall choices. @returns Native Levels edge. Only the
 * approach is rendered; the two cells are local planning anchors. A hangar
 * can be longer than a Levels cell, so we reserve the final 10 m of the
 * inside approach rather than lying about a 104 m room or scaling a passage.
 * Reserve the rest of the hall separately using the returned envelope. */
export function hangarIntent(c: HangarControls): LevelIntent {
  const z = (-c.bays * c.pitch) / 2;
  return {
    seed: 327,
    rooms: [
      {
        id: "airlock",
        shape: "box",
        at: [c.portalX, 0, z + 5],
        width: 10,
        depth: 10,
        height: c.portalHeight + 1,
      },
      { id: "outer", shape: "round", width: 12, height: c.endHeight + 1 },
    ],
    links: [
      {
        id: "approach",
        from: "airlock",
        to: "outer",
        bearing: -90,
        run: c.corridorLength,
        width: c.portalWidth,
        height: c.portalHeight,
        profile: "square",
        endProfile: c.endProfile,
        endWidth: c.endWidth,
        endHeight: c.endHeight,
        turn: c.bend,
        door: "none",
      },
    ],
    finish: {
      wall: c.stone,
      deck: c.floor,
      light: c.light,
      accent: c.brass,
      overhead: 0,
      windows: 0,
      abandonment: 0,
      damage: 0,
    },
  };
}
/** @param list - Named interfaces. @param id - Local suffix.
 * @returns Exact match, never an arbitrary first socket. */
function port(list: readonly Joint[], id: string) {
  const item = list.find((p) => p.id === "hangar." + id);
  if (!item) throw new RangeError("Missing " + id + " interface");
  return item;
}
/** @param c - Data independent of LOD. @returns Structural seams, bay poses,
 * parked craft and checked paired endpoints in hangar space. Each repeated
 * bay is offset directly from the origin, never by accumulated rotations. */
function arcade(c: HangarControls) {
  const vault = moduleJoints("vault", c),
    deck = moduleJoints("deck", c),
    alcove = moduleJoints("alcove", c);
  const mounts: Joint[] = [],
    berths: { id: string; at: Vec3; yaw: number }[] = [],
    fighters: typeof berths = [];
  const centres: number[] = [];
  const fit = (a: Joint, b: Joint) => {
    verifyMate(a, b);
    mounts.push(a, b);
  };
  // One slot per selected bay, evenly sampled away from the end walls.
  const occupied = new Set(
    Array.from({ length: c.pairs }, (_, i) => Math.floor((c.bays * (i + 0.5)) / c.pairs)),
  );
  if (occupied.size !== c.pairs) throw new RangeError("More requested N-1 pairs than bays");
  let last: LocalPose | undefined;
  for (let i = 0; i < c.bays; i++) {
    const id = "bay." + String(i),
      z = c.pitch * (i - (c.bays - 1) / 2),
      pose: LocalPose = { position: [0, 0, z], rotation: [0, 0, 0, 1] };
    centres.push(z);
    fit(
      placed(port(vault, "floor"), pose, id + ".vault"),
      placed(port(deck, "bed"), pose, id + ".deck"),
    );
    if (last)
      for (const [list, name] of [
        [vault, "vault"],
        [deck, "deck"],
      ] as const)
        fit(
          placed(port(list, "fore"), last, "bay." + String(i - 1) + "." + name),
          placed(port(list, "aft"), pose, id + "." + name),
        );
    last = pose;
    for (const side of ["west", "east"]) {
      const root = id + "." + side,
        wall = placed(port(vault, side), pose, id + ".vault"),
        opening = port(alcove, "opening");
      const frame = matingPose(wall, opening);
      fit(wall, placed(opening, frame, root));
      berths.push({ id: root, at: frame.position, yaw: -heading(frame) });
      const selected = Math.round((c.tiers - 1) * (side === "west" ? c.westRack : c.eastRack));
      for (let t = 0; t < c.tiers; t++) {
        const cup = placed(port(alcove, "cup." + String(t)), frame, root);
        if (!occupied.has(i) || t !== selected) {
          mounts.push(cup);
          continue;
        }
        // Dimensions describe free bore, not an exact metal-on-metal fit.
        // Certify the plug's published envelope before solving its pose.
        if (
          c.receiver < N1_BERTH_CLEARANCE.radius ||
          (cup.section[1] ?? 0) < N1_BERTH_CLEARANCE.depth
        )
          throw new RangeError("N-1 tail cannot clear the selected cup");
        const tail: Joint = { ...n1Berth, section: cup.section },
          owner = root + ".n1",
          craft = matingPose(cup, tail);
        if (craft.position[1] < 0 || Math.abs(craft.position[0]) - 5.5 < 16.05)
          throw new RangeError("Insufficient clearance for docking");
        fit(cup, placed(tail, craft, owner));
        fighters.push({ id: owner, at: craft.position, yaw: heading(craft) });
      }
    }
  }
  return { centres, berths, fighters, mounts };
}
/** @param c - Parking choices. @param mounts - Verified assembly evidence.
 * @returns The stair pose when the central ship is present. No second copy
 * of hatch or foot dimensions: reading these from the actual child keeps
 * a changed stance from silently stranding its stair above the deck. */
function land(c: HangarControls, mounts: Joint[]) {
  if (!c.royal) return;
  if (c.bays * c.pitch < 82) throw new RangeError("The 76 m starship needs 3 m clear at each end");
  const anchors = royalAnchors();
  for (const p of anchors.pads) {
    const dims = [p.width, p.depth];
    if (
      Math.abs(p.position[0]) + p.width / 2 > c.span / 2 ||
      Math.abs(p.position[2]) + p.depth / 2 > (c.pitch * c.bays) / 2
    )
      throw new RangeError("Unsupported landing skid");
    const support = floorMate("pad." + p.id, p.position, dims),
      shoe = skidMate("royal." + p.id, p.position, dims);
    verifyMate(support, shoe);
    mounts.push(support, shoe);
  }
  if (!c.boarding) return;
  const sill = anchors.boarding;
  if (!sill) throw new RangeError("Missing starboard landing");
  if (
    Math.abs(sill.width - c.stairWidth) > 1e-5 ||
    Math.abs(sill.position[1] - c.stairHeight) > 1e-5
  )
    throw new RangeError("Match the boarding stair width and height to the royal hatch");
  const hatch = joint("royal.sill", "boardingDeck", sill.position, sill.rotation, [sill.width]);
  const stair = moduleJoints("stair", c),
    head = port(stair, "head"),
    pose = matingPose(hatch, head);
  const landing = placed(head, pose, "stair"),
    foot = placed(port(stair, "foot"), pose, "stair");
  const support = floorMate("stair.ground", foot.pose.position, [c.stairWidth], true);
  verifyMate(hatch, landing);
  verifyMate(support, foot);
  mounts.push(hatch, landing, foot, support);
  return { at: pose.position, yaw: -heading(pose) };
}
/** @param overrides - Only desired independent changes. @returns All physical
 * and visual placements. The rear pedestrian opening is measured from the
 * geometry first, then checked against the separately planned Levels sweep.
 * The front flight aperture is a vault joint, NOT a pedestrian socket. */
export function planNabooHangar(overrides: Partial<HangarControls> = {}) {
  const c = admit(overrides),
    half = (c.bays * c.pitch) / 2;
  const socket: Socket = {
    via: "approach",
    at: [c.portalX, 0, -half],
    yaw: -Math.PI / 2,
    profile: "square",
    width: c.portalWidth,
    height: c.portalHeight,
  };
  const level = planLevel(hangarIntent(c)),
    run = level.links.find((e) => e.id === socket.via);
  if (!run) throw new RangeError("Missing Levels approach");
  const end = matchPassageEndpoint(socket, run);
  const passage = passageAttachment("hangar", "hangar.approach", socket);
  const train = arcade(c),
    stair = land(c, train.mounts);
  const flight = placed(
    port(moduleJoints("vault", c), "fore"),
    { position: [0, 0, half - c.pitch / 2], rotation: [0, 0, 0, 1] },
    "front",
  );
  // The shutter consumes the same structural opening as a subsequent
  // vault bay. Keep both IDs as evidence; a closed gate is never a free exit.
  if (c.flightGate) {
    const gate = placed(
      port(moduleJoints("vault", c), "aft"),
      { position: [0, 0, half + c.pitch / 2], rotation: [0, 0, 0, 1] },
      "shutter",
    );
    verifyMate(flight, gate);
    train.mounts.push(gate);
  }
  const halfWidth = c.span / 2 + c.recess;
  const bounds = {
    min: [-halfWidth, -0.32, -half - c.pier / 2 - 0.25] as Vec3,
    max: [halfWidth, c.spring + c.rise + 0.48, half + c.pier / 2 + 0.25] as Vec3,
  };
  return { c, half, run, end, socket, passage, flight, bounds, ...train, stair };
}
export type HangarPlan = ReturnType<typeof planNabooHangar>;
