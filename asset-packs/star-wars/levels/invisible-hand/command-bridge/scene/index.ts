import { applyPose, composePoses, rotateVector, type AssetBounds } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { buildBridgeFitting } from "../../../../props/invisible-hand/command-bridge-fittings";
import { fixed, LevelAssembly, scopedLevelId } from "../../../shared/assembly";
import { attestFloor, hasFloorContact, modulePort } from "../../contact";
import { bridgeSky } from "../../bridge-sky";
import {
  bridgeDeckY,
  bridgeMount,
  bridgeShellSurvey,
  bridgeWalkableSpan,
  buildCommandBridge,
} from "../index";
import { commandBridgeReason } from "./identity";
import { alignBridgeWing, poseAt } from "./rail";
import { approachCommandBridge } from "./approach";
import { bridgeSpill } from "./spill";
import { commandBridgeBudget } from "./audit";
import { planBridgeFittings, type BridgeFittingSite, type BridgeLayoutControls } from "./layout";

type Detail = 0 | 1 | 2;
type FittingEdits = NonNullable<Parameters<typeof buildBridgeFitting>[2]>;
type Fitting = ReturnType<typeof buildBridgeFitting>;
type Shell = Awaited<ReturnType<typeof buildCommandBridge>>;
export interface CommandBridgeSceneEdits {
  readonly shell?: NonNullable<Parameters<typeof buildCommandBridge>[1]>;
  readonly layout?: Partial<BridgeLayoutControls>;
  readonly console?: FittingEdits;
  readonly terminal?: FittingEdits;
  readonly seat?: FittingEdits;
  readonly chair?: FittingEdits;
  readonly pendant?: FittingEdits;
  readonly terminals?: boolean;
  /** Turn the control faces on the upper landing towards the bow. */
  readonly upperReturn?: boolean;
  /** Signed wing turn in degrees; zero omits the wings. */
  readonly wingTurn?: number;
  readonly wingWidth?: number;
  readonly approach?: NonNullable<Parameters<typeof approachCommandBridge>[2]>;
}

const space = (box: AssetBounds) => ({
  width: 2 * Math.max(Math.abs(box.min[0]), Math.abs(box.max[0])),
  depth: 2 * Math.max(Math.abs(box.min[2]), Math.abs(box.max[2])),
});
function shift(site: BridgeFittingSite, id: string, z: number): BridgeFittingSite {
  const [x0, y, z0] = site.position;
  return { ...site, id, position: [x0 + Math.sin(site.yaw) * z, y, z0 + Math.cos(site.yaw) * z] };
}

/** Mate a real part-local source port to a versioned shell-side support.
 * Only horizontal supports are used here; upright yaw keeps floor and ceiling
 * normals fixed. Coincidence alone is not enough, e.g. two male brackets. */
function mountOn(
  shell: Shell,
  assembled: LevelAssembly,
  fitting: Fitting,
  site: BridgeFittingSite,
  above = false,
) {
  const [x, y, z] = site.position;
  const own = modulePort(fitting.construction, fitting.mount);
  const host = bridgeMount(shell.plan, parseLocalId(site.id, "/bridge/mount"), x, z, above);
  const yaw = poseAt(fixed.position, site.yaw);
  const local = rotateVector(own.pose.position, yaw.rotation);
  const [hx, hy, hz] = host.pose.position;
  const placement = poseAt([hx - local[0], hy - local[1], hz - local[2]], site.yaw);
  const fitted = composePoses(placement, own.pose);
  const a = rotateVector([0, 0, 1], fitted.rotation);
  const b = rotateVector([0, 0, 1], host.pose.rotation);
  if (
    own.contract !== host.contract ||
    own.version !== host.version ||
    Math.abs(y - hy) > 1e-5 ||
    Math.hypot(fitted.position[0] - hx, fitted.position[1] - hy, fitted.position[2] - hz) > 1e-5 ||
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > -0.999
  ) {
    throw RangeError("Bridge fitting cannot mate with shell port " + site.id);
  }
  if (!hasFloorContact(shell.contact, host.pose.position)) {
    throw RangeError("Bridge support has no contact surface at " + site.id);
  }
  // A supported centre may still leave a mitred wing over the edge, or
  // a bracket outside the tapered ceiling. On either convex level the
  // four corners of the actual rotated stock bound the whole fitting.
  // The row solver separately reserves the nonconvex ramp exclusion.
  const { min, max } = fitting.bounds;
  for (const u of [min[0], max[0]])
    for (const v of [min[2], max[2]]) {
      const [a, , b] = applyPose([u, 0, v], placement);
      const corner = bridgeMount(shell.plan, site.id, a, b, above);
      if (
        Math.abs(corner.pose.position[1] - y) > 1e-5 ||
        !hasFloorContact(shell.contact, corner.pose.position)
      )
        throw RangeError("Bridge fitting straddles a level change: " + site.id);
    }
  if (above) {
    if (hy + min[1] - bridgeDeckY(shell.plan, x, z) < 2.08) {
      throw RangeError("Pendant reduces the bridge headroom below 2.08 m");
    }
  } else if (hy + max[1] >= shell.plan.roofMountY) {
    throw RangeError("Bridge fitting intersects the roof");
  }
  attestFloor(shell.contact, fitting.construction, placement);
  assembled.append(site.id, placement, fitting);
  return { host, fitting: own, placement };
}

/** Assemble the forward bridge from independent structural and fittings
 * providers. Aft transfer access is opt-in and must mate at a native Levels
 * socket. Cutaway is render-only: it never erases a backing or collider. */
export async function buildCommandBridgeScene(
  lod: Detail = 0,
  edits: CommandBridgeSceneEdits = {},
) {
  // A dark ceiling and neutral steel keep the strip lights readable under
  // the normal model viewer lighting. Explicit finish edits always win.
  const shell = await buildCommandBridge(lod, {
    cap: 0x232428,
    paint: 0x53545a,
    iron: 0x42434a,
    paving: 0x666064,
    lightMetal: 0xb8b9b6,
    guide: 0x66d13e,
    bounce: 0.12,
    roughness: 0.42,
    mullion: 0.4,
    rail: 0.34,
    glow: 1.38,
    ...edits.shell,
  });
  const c = shell.plan.c;
  const turn = edits.wingTurn ?? -42;
  const width = edits.wingWidth ?? 1.72;
  if (!Number.isFinite(turn) || Math.abs(turn) > 50) throw RangeError("Invalid console wing turn");
  const wingAngle = (turn * Math.PI) / 180;
  const split = turn / 2;
  const rail = {
    height: 1.26,
    depth: 0.94,
    stripHeight: 0.29,
    rows: 1,
    skin: 0x6a6664,
    frame: 0x49484a,
    signal: 0x9cff27,
    emission: 1,
    ...edits.console,
  };
  const wing = (side: -1 | 1) =>
    buildBridgeFitting("bridge-console", lod, {
      ...rail,
      width,
      bays: 1,
      leftMiter: side === 1 ? -split : 0,
      rightMiter: side === -1 ? split : 0,
    });
  const wings = turn ? ([wing(-1), wing(1)] as const) : undefined;

  const counter = buildBridgeFitting("bridge-console", lod, {
    width: 3.55,
    bays: 2,
    ...rail,
    leftMiter: -split,
    rightMiter: split,
  });
  const chair = buildBridgeFitting("command-chair", lod, edits.chair);
  const seat = buildBridgeFitting("bridge-seat", lod, edits.seat);
  const terminal = buildBridgeFitting("bridge-terminal", lod, {
    height: 1.62,
    width: 1.03,
    face: 0x97a418,
    ...edits.terminal,
  });
  const pendant = buildBridgeFitting("bridge-pendant", lod, {
    width: 2.18,
    panelHeight: 0.66,
    drop: 2.56,
    face: 0xa3ae13,
    ...edits.pendant,
  });
  const bank = space(counter.bounds);
  const operator = space(seat.bounds);
  const station = space(terminal.bounds);
  const overhead = edits.layout?.overhead === false ? undefined : space(pendant.bounds);
  const equipped = edits.terminals !== false;
  if (
    edits.layout?.rows !== 0 &&
    edits.layout?.overhead !== false &&
    shell.plan.roofMountY + pendant.bounds.min[1] <=
      Math.max(
        counter.bounds.max[1],
        equipped ? Math.max(terminal.bounds.max[1], seat.bounds.max[1]) : 0,
      )
  ) {
    throw RangeError("Suspended display intersects the station envelope");
  }
  const end = (fitting: Fitting, side: "left" | "right") => {
    const port = fitting.construction.attachments.find((port) => port.id === side);
    if (!port) throw RangeError("Console rail is missing its " + side + " profile");
    return modulePort(fitting.construction, port);
  };
  const trial: BridgeFittingSite = { id: "trial", position: [0, 0, 0], yaw: 0 };
  const attachWings = (at: BridgeFittingSite) =>
    wings
      ? ([
          alignBridgeWing(
            at,
            end(counter, "left"),
            end(wings[0], "right"),
            at.id + ".wing.left",
            at.yaw - wingAngle,
          ),
          alignBridgeWing(
            at,
            end(counter, "right"),
            end(wings[1], "left"),
            at.id + ".wing.right",
            at.yaw + wingAngle,
          ),
        ] as const)
      : undefined;
  const fitted = attachWings(trial);
  // At z=depth/2 the shortest inside chord has lost half the depth
  // times tan(half-turn) at each end. A wide chair or console head may
  // intersect those returns even when its own centre is unobstructed.
  if (equipped && turn < 0 && edits.layout?.rows !== 0) {
    const inside =
      2 * end(counter, "right").pose.position[0] + bank.depth * Math.tan(wingAngle / 2);
    if (Math.max(station.width, operator.width) > inside)
      throw RangeError("Terminal or seat exceeds the clear width between console returns");
  }
  // These conservative projections also reserve the wing volume in rotated
  // station rows. The fitting pieces themselves keep their individual ports.
  let minRailZ = -bank.depth / 2;
  let maxRailZ = bank.depth / 2;
  let railWidth = bank.width;
  if (wings && fitted) {
    for (const i of [0, 1] as const) {
      const size = space(wings[i].bounds);
      const [x, , z] = fitted[i].position;
      const dx =
        (Math.abs(Math.cos(wingAngle)) * size.width + Math.abs(Math.sin(wingAngle)) * size.depth) /
        2;
      const dz =
        (Math.abs(Math.sin(wingAngle)) * size.width + Math.abs(Math.cos(wingAngle)) * size.depth) /
        2;
      minRailZ = Math.min(minRailZ, z - dz);
      maxRailZ = Math.max(maxRailZ, z + dz);
      railWidth = Math.max(railWidth, 2 * (Math.abs(x) + dx));
    }
  }
  // Put the terminal and crew chair inside the bank's reserved footprint.
  // The centre of the plan represents that full footprint, not the console.
  const travel = equipped
    ? Math.max(maxRailZ, bank.depth / 2 + station.depth + operator.depth + 0.31)
    : maxRailZ;
  const low = minRailZ;
  const groupCenter = (travel + low) / 2;
  const layout = planBridgeFittings(
    {
      aft: shell.plan.aft,
      nose: shell.plan.fore,
      floor: 0,
      ceiling: shell.plan.roofMountY,
      span: (z) => bridgeWalkableSpan(shell.plan, z),
      ...(c.rise
        ? { tier: { top: shell.plan.rampTop, rise: c.rise, width: c.rampWidth, run: c.rampRun } }
        : {}),
    },
    {
      width: Math.max(
        railWidth,
        overhead?.width ?? 0,
        equipped ? Math.max(station.width, operator.width) : 0,
      ),
      depth: Math.max(travel - low, overhead?.depth ?? 0),
    },
    space(chair.bounds),
    {
      aftClearance: Math.max(c.pierDepth + 0.25, 1.55),
      bankYaw: (7 * Math.PI) / 180,
      setback: 0.04,
      ...edits.layout,
    },
  );
  const assembled = new LevelAssembly({
    label: "Invisible Hand forward command bridge",
    path: "/command-bridge/scene",
    accuracy: "conservative",
    fixedReason: commandBridgeReason,
    budget: commandBridgeBudget,
    survey: bridgeShellSurvey,
  });
  const stations = layout.banks.map((site) => {
    // A return row lets personnel above the step face the command area.
    // A half-turn preserves the reserved rectangle and the same side aisles.
    const turnBack = c.rise > 0 && site.position[1] === 0 && edits.upperReturn !== false;
    const at = turnBack ? { ...site, yaw: site.yaw + Math.PI } : site;
    // Station yaw is the seated operator's gaze. The console apron faces
    // local −Z while the reader faces +Z. Turn the whole rail and terminal
    // toward the operator, *not* the seat. A matching pair of wings then
    // wraps around the operator and presents its lamps towards the bow.
    const reader = { ...at, yaw: at.yaw + Math.PI };
    const core = shift(reader, at.id, -groupCenter);
    return { at, reader, core, wingSites: attachWings(core) };
  });
  // Deposit the same independently assembled LED strips onto the shell
  // before assembly, so the atlas and every UV stream count in the budget.
  const spill = bridgeSpill(shell.plan);
  const railCore = spill.rail(
    counter,
    stations.map((s) => s.core),
  );
  const railWing = wings?.map((side, i) =>
    spill.rail(
      side,
      stations.flatMap((s) => s.wingSites?.[i] ?? []),
    ),
  );
  assembled.append("room", fixed, { ...shell, meshes: spill.room(shell.complete) });
  const mounts = [];
  for (const { at, reader, core, wingSites } of stations) {
    mounts.push(mountOn(shell, assembled, railCore, core));
    if (railWing && wingSites) {
      for (const i of [0, 1] as const) {
        const piece = railWing[i];
        if (!piece) throw RangeError("Missing bridge console wing");
        mounts.push(mountOn(shell, assembled, piece, wingSites[i]));
      }
    }
    if (equipped) {
      const keyZ = bank.depth / 2 + station.depth / 2 + 0.11;
      const seatZ = bank.depth / 2 + station.depth + operator.depth / 2 + 0.21;
      mounts.push(
        mountOn(shell, assembled, terminal, shift(reader, at.id + ".terminal", keyZ - groupCenter)),
      );
      mounts.push(mountOn(shell, assembled, seat, shift(at, at.id + ".seat", groupCenter - seatZ)));
    }
  }
  if (layout.command) mounts.push(mountOn(shell, assembled, chair, layout.command));
  for (const at of layout.monitors) mounts.push(mountOn(shell, assembled, pendant, at, true));
  let approach;
  if (edits.approach !== undefined) {
    const door = shell.plan.door;
    if (!door) throw RangeError("Cannot fit a corridor to the sealed bridge");
    approach = await approachCommandBridge(lod, door, edits.approach);
    assembled.append("aft-access", fixed, { ...approach, meshes: approach.intact });
  }
  const result = assembled.finish(lod, c.cutaway);
  // Publish the verified receiving ports in exactly the room part frame
  // used by LevelAssembly, so later editors can remount a separate fitting.
  const receiving = mounts.map(({ host }) => ({
    ...host,
    id: scopedLevelId("room", "seat." + host.id, "/command-bridge/scene"),
    part: scopedLevelId("room", host.part, "/command-bridge/scene"),
  }));
  const construction = {
    ...result.construction,
    attachments: [...result.construction.attachments, ...receiving],
    lods: result.construction.lods.map((level) => ({
      ...level,
      ports: [...level.ports, ...receiving.map((port) => port.id)],
    })),
  };
  const spaceView = c.spaceView && !c.cutaway;
  return {
    ...result,
    construction,
    meshes: spaceView ? [...result.meshes, bridgeSky(lod, c.seed)] : result.meshes,
    ...(spaceView ? { presentation: "space" as const } : {}),
    ...(approach ? { joint: approach.joint } : {}),
    mounts,
    aft: shell.plan.door,
    layout: { ...layout, banks: stations.map(({ at }) => at) },
    facts: {
      LOD: lod,
      "Deck rise (m)": c.rise,
      "Operator banks": layout.banks.length,
      "Verified fitting mounts": mounts.length,
      "Aft entry": shell.plan.door ? "Open" : "Sealed",
      "Triangles (intact)": result.triangles,
      "Physical faces": result.contact.length / 9,
    },
  };
}
