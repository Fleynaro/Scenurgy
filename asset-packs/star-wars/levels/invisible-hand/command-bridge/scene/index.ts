import { composePoses, rotateVector, type AssetBounds } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { buildBridgeFitting } from "../../../../props/invisible-hand/command-bridge-fittings";
import { fixed, LevelAssembly, scopedLevelId } from "../../../shared/assembly";
import { attestFloor, hasFloorContact, modulePort } from "../../contact";
import { bridgeSky } from "../../bridge-sky";
import { bridgeMount, bridgeShellSurvey, bridgeWalkableSpan, buildCommandBridge } from "../index";
import { commandBridgeReason } from "./identity";
import { alignBridgeWing, poseAt } from "./rail";
import { approachCommandBridge } from "./approach";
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
  const [x, , z] = site.position;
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
    Math.hypot(fitted.position[0] - hx, fitted.position[1] - hy, fitted.position[2] - hz) > 1e-5 ||
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > -0.999
  ) {
    throw RangeError("Bridge fitting cannot mate with shell port " + site.id);
  }
  if (!hasFloorContact(shell.contact, host.pose.position)) {
    throw RangeError("Bridge support has no contact surface at " + site.id);
  }
  if (above) {
    if (hy + fitting.bounds.min[1] < 2.08) {
      throw RangeError("Pendant reduces the bridge headroom below 2.08 m");
    }
  } else {
    attestFloor(shell.contact, fitting.construction, placement);
  }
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
  const shell = await buildCommandBridge(lod, edits.shell);
  const c = shell.plan.c;
  const turn = edits.wingTurn ?? -32;
  const width = edits.wingWidth ?? 1.24;
  if (!Number.isFinite(turn) || Math.abs(turn) > 50) throw RangeError("Invalid console wing turn");
  const wingAngle = (turn * Math.PI) / 180;
  const split = turn / 2;
  const wing = (side: -1 | 1) =>
    buildBridgeFitting("bridge-console", lod, {
      ...edits.console,
      width,
      bays: 1,
      leftMiter: side === 1 ? -split : 0,
      rightMiter: side === -1 ? split : 0,
    });
  const wings = turn ? ([wing(-1), wing(1)] as const) : undefined;

  const counter = buildBridgeFitting("bridge-console", lod, {
    width: 3.55,
    bays: 3,
    ...edits.console,
    leftMiter: -split,
    rightMiter: split,
  });
  const chair = buildBridgeFitting("command-chair", lod, edits.chair);
  const seat = buildBridgeFitting("bridge-seat", lod, edits.seat);
  const terminal = buildBridgeFitting("bridge-terminal", lod, edits.terminal);
  const pendant = buildBridgeFitting("bridge-pendant", lod, { drop: 2.24, ...edits.pendant });
  const bank = space(counter.bounds);
  const operator = space(seat.bounds);
  const station = space(terminal.bounds);
  const equipped = edits.terminals !== false;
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
      aft: -0.38 * c.depth,
      nose: 0.35 * c.depth,
      floor: 0,
      ceiling: shell.plan.roofMountY,
      span: (z) => bridgeWalkableSpan(shell.plan, z),
    },
    {
      width: equipped ? Math.max(railWidth, station.width, operator.width) : railWidth,
      depth: travel - low,
    },
    space(chair.bounds),
    { aftClearance: 0.75, bankYaw: 0.12, setback: 0.16, ...edits.layout },
  );
  const assembled = new LevelAssembly({
    label: "Invisible Hand forward command bridge",
    path: "/command-bridge/scene",
    accuracy: "conservative",
    fixedReason: commandBridgeReason,
    budget: commandBridgeBudget,
    survey: bridgeShellSurvey,
  });
  assembled.append("room", fixed, { ...shell, meshes: shell.complete });
  const mounts = [];
  for (const at of layout.banks) {
    const core = shift(at, at.id, -groupCenter);
    mounts.push(mountOn(shell, assembled, counter, core));
    const wingSites = attachWings(core);
    if (wings && wingSites) {
      for (const i of [0, 1] as const)
        mounts.push(mountOn(shell, assembled, wings[i], wingSites[i]));
    }
    if (equipped) {
      const keyZ = bank.depth / 2 + station.depth / 2 + 0.11;
      const seatZ = bank.depth / 2 + station.depth + operator.depth / 2 + 0.21;
      mounts.push(
        mountOn(shell, assembled, terminal, shift(at, at.id + ".terminal", keyZ - groupCenter)),
      );
      mounts.push(mountOn(shell, assembled, seat, shift(at, at.id + ".seat", seatZ - groupCenter)));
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
    layout,
    facts: {
      LOD: lod,
      "Operator banks": layout.banks.length,
      "Verified fitting mounts": mounts.length,
      "Aft entry": shell.plan.door ? "Open" : "Sealed",
      "Triangles (intact)": result.triangles,
      "Physical faces": result.contact.length / 9,
    },
  };
}
