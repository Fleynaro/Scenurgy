import type { AttachmentPort } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Run, Socket } from "./spatial";

/** One tenth of a millimetre in local metre space, shared by shell and custom modules. */
const seamTolerance = 0.0001;
/** About 0.0008°: match the full yaw, including wraparound at ±π. */
const yawTolerance = 1.5e-5;

/**
 * Publish the ordinary Levels passage port for a custom wall opening or corridor.
 *
 * A Levels socket stores the *room's* outward bearing, measured in the XZ plane
 * from +X towards +Z. The right-handed SDK quaternion needs the opposite sign;
 * the exterior face of the sweep then needs an extra half-turn. This preserves
 * exact opposed normals even if each side was built at a different LOD.
 *
 * @param owner - Stable semantic part key associated with the actual opening.
 * @param id - Stable local port key, scoped by the builder.
 * @param socket - Finished aperture and floor centre from the planning contract.
 * @param side - Which side of the seam publishes this attachment.
 */
export function passageAttachment(
  owner: string,
  id: string,
  socket: Socket,
  side: "room" | "sweep" = "room",
): AttachmentPort {
  const a = -(socket.yaw + (side === "sweep" ? Math.PI : 0)) / 2;
  return {
    id: parseLocalId(id, ""),
    part: parseLocalId(owner, ""),
    contract: parseSymbol("levels:Passage", ""),
    version: 1,
    required: true,
    tolerance: seamTolerance,
    pose: { position: socket.at, rotation: [0, Math.sin(a), 0, Math.cos(a)] },
  };
}

/**
 * Match the finished mouth against an independently planned Levels sweep.
 * Run endpoints store the neighbouring room frame on both ends: compare
 * those two room frames here, not a room and an already reversed quaternion.
 *
 * Shapes and dimensions are checked as well as the origin; identical floor
 * alignment cannot make a round section fit a rectangular opening. To join
 * different profiles or sizes, author a standard taper/adapter Run with this
 * aperture on the near end and the other aperture on its far end.
 *
 * @returns Native endpoint index (A=0, B=1), or throws if neither is compatible.
 */
export function matchPassageEndpoint(socket: Socket, run: Run): 0 | 1 {
  for (const index of [0, 1] as const) {
    const end = index === 0 ? run.a : run.b;
    const yaw = end.yaw - socket.yaw;
    const angle = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    if (
      socket.profile === end.profile &&
      Math.abs(end.width - socket.width) <= seamTolerance &&
      Math.abs(end.height - socket.height) <= seamTolerance &&
      Math.abs(angle) <= yawTolerance &&
      Math.hypot(end.at[0] - socket.at[0], end.at[1] - socket.at[1], end.at[2] - socket.at[2]) <=
        seamTolerance
    )
      return index;
  }
  throw new RangeError("Levels sweep does not fit the passage opening");
}
