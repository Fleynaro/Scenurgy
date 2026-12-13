import { applyPose, composePoses, type AttachmentPort, type LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { fixed } from "../../shared/assembly";
import type { Controls } from "./controls";
import { local, key } from "./identity";
import { signs } from "./stock";

const q = Math.SQRT1_2;
const turns = {
  front: fixed.rotation,
  back: [0, 1, 0, 0],
  down: [q, 0, 0, q],
  up: [-q, 0, 0, q],
} as const;
export const position = (x: number, y: number, z: number): LocalPose => ({
  ...fixed,
  position: [x, y, z],
});
/** Structural plugs use +Z as normal. Only the crew doorway follows
 * Levels' clockwise bearing convention, so it must use passageAttachment. */
export function port(
  id: string,
  contract: string,
  point: Vec3,
  direction: keyof typeof turns,
): AttachmentPort {
  return {
    id: local(id),
    part: local("root"),
    contract: key(contract),
    version: 1,
    required: false,
    tolerance: 0.0001,
    pose: { position: point, rotation: turns[direction] },
  };
}
/** Reject independently authored pieces whose shoulders do not sit flush.
 * The two keyed rectangular frames also keep the same +X or +Y clock axis. */
export function mate(face: AttachmentPort, plug: AttachmentPort | undefined, pose: LocalPose) {
  if (!plug || face.contract !== plug.contract || face.version !== plug.version)
    throw Error("Incompatible Temple hangar fitting");
  const child = composePoses(pose, plug.pose);
  const normal = applyPose([0, 0, -1], face.pose),
    out = applyPose([0, 0, 1], child);
  const clock: Vec3 = face.contract === key("lampSeat") ? [1, 0, 0] : [0, 1, 0];
  const a = applyPose(clock, face.pose),
    b = applyPose(clock, child);
  const apart = (p: Vec3, v: Vec3) =>
    Math.hypot(p[0] - v[0], p[1] - v[1], p[2] - v[2]) > Math.min(face.tolerance, plug.tolerance);
  if (apart(child.position, face.pose.position) || apart(normal, out) || apart(a, b))
    throw Error("Unseated Temple hangar fitting: " + face.id);
}
/** Preserve the walkway independently of the number of occupied berths.
 * The full 17 m span must fit between the stripe and the storage curb. */
export function plan(c: Controls) {
  const w = c.width / 2,
    d = c.depth / 2,
    h = c.height;
  const sockets: Socket[] = [
    {
      via: "crew",
      at: [c.crewOffset, 0, d],
      profile: "square",
      width: c.doorWidth,
      height: c.doorHeight,
      yaw: Math.PI / 2,
    },
  ];
  // Reserve the service hatch on the longer rear wing. It cannot overlap
  // the high shoulders, even with the narrowest bay and widest crew frame.
  const auxiliary = (c.crewOffset < 0 ? 1 : -1) * (w - 5.5);
  if (c.service && !c.doorClosed)
    sockets.push({
      via: "service",
      at: [auxiliary, 0, d],
      profile: "square",
      width: 2.4,
      height: 2.8,
      yaw: Math.PI / 2,
    });
  const gate = port("throat", "apertureSeat", [0, 0, -d], "back");
  const berths = signs.map((s) => {
    const name = s < 0 ? "west" : "east",
      x = s * (c.aisle / 2 + 9.6 + (w - 27) * 0.45);
    const at: Vec3 = [x, 0, c.berthShift];
    return { name, at, occupied: c[name], seat: port(name, "berthSeat", at, "up") };
  });
  const lamps = berths.flatMap(({ name, at }) =>
    Array.from({ length: c.pairs }, (_, i) => {
      const z = d * ((1.6 * (i + 0.5)) / c.pairs - 0.8);
      return port(name + ".light" + String(i), "lampSeat", [at[0], h, z], "down");
    }),
  );
  return {
    w,
    d,
    h,
    c,
    auxiliary,
    sockets,
    gate,
    lamps,
    berths,
    attachments: [
      ...sockets.map((s) => passageAttachment("root", s.via, s)),
      gate,
      ...berths.map((b) => b.seat),
      ...lamps,
    ],
  };
}
export type Plan = ReturnType<typeof plan>;
