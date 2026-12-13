import {
  matchPassageEndpoint,
  passageAttachment,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import type { AssetConstruction, AttachmentPort } from "@scenurgy/asset-sdk";

/** A seam refers to actual child construction IDs rather than a duplicated
 * room graph. Building previews can use different LODs behind the same port. */
export interface HandRouteJoin {
  readonly name: string;
  readonly socket: Socket;
  readonly roomPort: AttachmentPort;
  readonly corridorPort: AttachmentPort;
}

/** @param socket - The room-side aperture measured from its own builder.
 * @param run - Native loft with both independently measured room frames.
 * @param end - Intended end; reversed reuse must change the binding, not just fit by chance.
 * @param room - Matching uncut construction port.
 * @param corridor - Independent uncut construction containing the loft's sweep port.
 * @returns A checked as-built handoff at the common finished floor. */
export function verifyRouteJoin(
  name: string,
  socket: Socket,
  run: Run,
  end: 0 | 1,
  room: AttachmentPort,
  corridor: Pick<AssetConstruction, "attachments">,
): HandRouteJoin {
  if (matchPassageEndpoint(socket, run) !== end)
    throw RangeError("Invisible Hand route joined the wrong end: " + name);
  const [x, y, z] = socket.at;
  const near = (p: AttachmentPort) =>
    Math.hypot(p.pose.position[0] - x, p.pose.position[1] - y, p.pose.position[2] - z) <=
    Math.min(room.tolerance, p.tolerance);
  const matching = corridor.attachments.filter(
    (p) => p.contract === room.contract && p.version === room.version && near(p),
  );
  const port = matching[0];
  if (!near(room) || matching.length !== 1 || !port)
    throw RangeError("Invisible Hand route has no unique matching construction port: " + name);
  // Check sign-invariant quaternion distance against both native frames.
  // A zero dot product *between* two arbitrary poses would also accept a
  // vertically rolled threshold, even though its floor no longer aligns.
  function fits(p: AttachmentPort, side: "room" | "sweep") {
    const expected = passageAttachment(p.part, p.id, socket, side);
    const q = p.pose.rotation,
      e = expected.pose.rotation;
    return (
      p.contract === expected.contract &&
      p.version === expected.version &&
      Math.min(
        Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2], q[3] - e[3]),
        Math.hypot(q[0] + e[0], q[1] + e[1], q[2] + e[2], q[3] + e[3]),
      ) <= 7.5e-6
    );
  }
  if (!fits(room, "room") || !fits(port, "sweep"))
    throw RangeError("Invisible Hand route mouths do not face each other: " + name);
  return { name, socket, roomPort: room, corridorPort: port };
}
