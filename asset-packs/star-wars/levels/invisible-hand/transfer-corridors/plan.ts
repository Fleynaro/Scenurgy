import {
  baseFinish,
  matchPassageEndpoint,
  planLevel,
  point,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { transferControls, type TransferControls } from "./controls";

/** Suppress generic mechanical dressing, not the actual Levels sweep,
 * walk surface or its native contact/slot proof. */
export function lining(c: TransferControls) {
  return {
    ...baseFinish,
    wall: c.frame,
    deck: c.deck,
    rib: c.frame,
    light: c.light,
    accent: c.stamp,
    glow: c.glow,
    roughness: c.roughness,
    bay: c.pitch,
    windows: 0,
    damage: 0,
    abandonment: 0,
    panels: 0,
    ribs: 0,
    overhead: 0,
    lamps: 0,
    pipes: 0,
    grille: 0,
    guidance: 0,
    stripes: 0,
    rings: 0,
    deckJoints: 0,
    edgeTrim: 0,
    portalLight: 0,
  };
}
/** @param radians - Native Levels turn.
 * @returns Unquantized degrees. Divide by a radian-per-degree once:
 * multiplying by 180 first pushes a legal ±150° just outside its domain. */
export function transferDegrees(radians: number): number {
  return radians / (Math.PI / 180);
}

/** @param run - Externally planned native arc. @returns After proving both
 * aperture poses including tangent and rise, and the same safe inside tread
 * and bend limits as Levels. A forged target must not kink the final bay. */
export function checkTransferRun(run: Run) {
  const { a, b, turn, length, steps } = run,
    rise = b.at[1] - a.at[1];
  transferControls({
    width: a.width,
    height: a.height,
    profile: a.profile,
    endWidth: b.width,
    endHeight: b.height,
    endProfile: b.profile,
    turn: transferDegrees(turn),
    length,
    rise,
  });
  if (
    ![...a.at, ...b.at, a.yaw, b.yaw].every(Number.isFinite) ||
    [...a.at, ...b.at].some((x) => Math.abs(x) > 1000) ||
    !Number.isInteger(steps) ||
    steps < 0 ||
    steps > 120 ||
    run.door !== "none" ||
    !run.open
  )
    throw RangeError("Expected an open, bounded Levels transfer run");
  const radius = Math.max(a.width, b.width) / 2,
    angle = Math.abs(turn);
  if (
    length + 1e-6 <
      Math.max(
        (radius + 0.9) * angle,
        steps ? steps * 0.28 + radius * angle : Math.abs(rise) * 5,
        Math.abs(a.width - b.width) / 2,
        Math.abs(a.height - b.height) / 2,
      ) ||
    (steps &&
      (!rise || Math.abs(rise) > steps * 0.18 + 1e-6 || angle > (steps * Math.PI) / 24 + 1e-6))
  )
    throw RangeError("Transfer bend or slope exceeds inside clearance");
  const target: Socket = {
    ...b,
    at: point(a.at, a.yaw, turn, length, rise, 1),
    yaw: a.yaw + turn + Math.PI,
  };
  if (matchPassageEndpoint(target, run) !== 1) throw RangeError("Invalid transfer trajectory");
}
/** @param input - Shared geometry fields. @param socket - Source room, e.g.
 * the General's upper threshold. @returns An actual native Levels link. We
 * place two circular envelope reservations in a temporary local chart; their
 * projection onto any bearing is identical. Only the resulting sweep is
 * instantiated. The neighbour pockets do not become invisible extra rooms. */
export function planTransferCorridor(input: Partial<TransferControls> = {}, socket?: Socket): Run {
  const c = transferControls({
    ...(socket ? { width: socket.width, height: socket.height, profile: socket.profile } : {}),
    ...input,
  });
  const at: Vec3 = socket?.at ?? [0, 0, 0],
    yaw = socket?.yaw ?? -Math.PI / 2;
  const size = Math.max(c.width, c.endWidth) + 2;
  const { links } = planLevel({
    rooms: [
      { id: "origin", shape: "round", width: size, height: c.height + 1, at: [0, 0, 0] },
      { id: "target", shape: "round", width: size, height: c.endHeight + 1 },
    ],
    links: [
      {
        id: "transfer",
        from: "origin",
        to: "target",
        width: c.width,
        height: c.height,
        profile: c.profile,
        endWidth: c.endWidth,
        endHeight: c.endHeight,
        endProfile: c.endProfile,
        bearing: -90,
        run: c.length,
        turn: c.turn,
        rise: c.rise,
        stairs: c.stairs,
      },
    ],
    finish: lining(c),
  });
  const r = links[0];
  if (!r) throw RangeError("No usable transfer route");
  const run: Run = {
    ...r,
    a: { ...r.a, at, yaw },
    b: { ...r.b, at: point(at, yaw, r.turn, r.length, c.rise, 1), yaw: yaw + r.turn + Math.PI },
  };
  checkTransferRun(run);
  if (socket && matchPassageEndpoint(socket, run) !== 0)
    throw RangeError("Incompatible transfer entrance");
  return run;
}
/** @param exit - Target *room* socket of a preceding passage. @returns Source
 * bearing for a continuation without a room. This extra half turn is different
 * from attaching a target room, which uses the stored bearing as is. */
export function continueTransfer(exit: Socket): Socket {
  return { ...exit, yaw: exit.yaw + Math.PI };
}
