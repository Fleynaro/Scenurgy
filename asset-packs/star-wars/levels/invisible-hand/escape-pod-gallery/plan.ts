import type { AttachmentPort } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { planTransferCorridor, continueTransfer } from "../transfer-corridors/plan";
import { escapeControls, type EscapeEdits } from "./controls";
import { local } from "./identity";

/** Each mounting frame lies on the INSIDE face; its +Z points back into
 * the corridor and +Y remains ship-up. Azimuth here is SDK Y rotation,
 * not a Levels bearing. The inlet part origin is the exact seat centre. */
export interface EscapeStation {
  readonly id: string;
  readonly side: -1 | 1;
  readonly index: number;
  readonly port: AttachmentPort;
  readonly crown: AttachmentPort;
  readonly at: Vec3;
  readonly yaw: number;
  readonly diameter: number;
  readonly range: number;
}
export const sides = [-1, 1] as const;
/** Datum constants specified by the independent circular escape hatch:
 * 75 mm radial liner allowance, a 100 mm high clear chord and 200 mm of
 * threshold in front of the wall. The stair touches but does not overlap it. */
export const allowance = 0.075,
  chord = 0.1,
  threshold = 0.2,
  thickness = 0.18;
/** @param edits - Sparse shell recipe. @param from - Actual Levels room
 * opening. A conflicting explicit profile must require an adapter, never
 * silently stretch a neighbouring vessel's bulkhead.
 * @returns One native axis, both datums and the physical bay frames. */
export function planEscapeGallery(edits: EscapeEdits = {}, from?: Socket) {
  const c = escapeControls({
    ...(from ? { profile: from.profile, mouthWidth: from.width, mouthHeight: from.height } : {}),
    ...edits,
  });
  const length = c.bays * c.pitch + 2 * c.margin;
  const run = planTransferCorridor(
    {
      length,
      width: c.mouthWidth,
      height: c.mouthHeight,
      profile: c.profile,
      endWidth: c.mouthWidth,
      endHeight: c.mouthHeight,
      endProfile: c.profile,
    },
    from,
  );
  // Levels measures its horizontal angle from +X toward +Z. Positive
  // range goes away from the bridge, positive local X is starboard.
  const { yaw, at } = run.a,
    co = Math.cos(yaw),
    si = Math.sin(yaw);
  const vector = ([x, y, r]: Vec3): Vec3 => [-si * x + co * r, y, co * x + si * r];
  const point = (v: Vec3): Vec3 => {
    const a = vector(v);
    return [at[0] + a[0], at[1] + a[1], at[2] + a[2]];
  };
  const half = c.width / 2,
    walk = Math.max(c.aisle, c.mouthWidth) / 2;
  // Raising the collar for very large hatches preserves its heel clearance.
  // A zero-lift apron uses the same cells, without a zero-height riser.
  const center = c.lift + 0.345 + c.diameter / 2;
  const sill = center - c.diameter / 2 + chord;
  const shoulder = c.height - Math.min(c.arch, c.height - center - 1.58);
  const crown = half - Math.min(1.58, half - walk - 0.24);
  const apron = half - threshold - c.tread * 3 - 0.08;
  if (apron - walk < 0.55) throw RangeError("No safe escape gallery approach ramp");
  const stations: EscapeStation[] = [];
  for (let i = 0; i < c.bays; i++) {
    const range = c.margin + (i + 0.5) * c.pitch;
    for (const side of sides) {
      const id = (side < 0 ? "port-" : "starboard-") + String(i + 1);
      const normal = vector([-side, 0, 0]);
      const azimuth = Math.atan2(normal[0], normal[2]);
      const pose = point([side * half, center, range]);
      const port: AttachmentPort = {
        id: local("escape." + id + ".mount"),
        part: local("escape." + id),
        contract: parseSymbol("star-wars:escapePod.wallMount", ""),
        version: 1,
        required: true,
        tolerance: 0.0001,
        pose: {
          position: [0, 0, 0],
          rotation: [0, Math.sin(azimuth / 2), 0, Math.cos(azimuth / 2)],
        },
      };
      const crown: AttachmentPort = {
        id: local("escape." + id + ".crown"),
        part: local("escape." + id),
        contract: parseSymbol("star-wars:escapePod.crownMount", ""),
        version: 1,
        required: false,
        tolerance: 0.0001,
        pose: {
          position: [normal[0] * 0.085, c.diameter / 2 + 0.525, normal[2] * 0.085],
          rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
        },
      };
      stations.push({
        id,
        index: i,
        side,
        range,
        at: pose,
        yaw: azimuth,
        port,
        crown,
        diameter: c.diameter,
      });
    }
  }
  const entry = {
    socket: run.a,
    port: passageAttachment("escape", "escape.entry", run.a, "sweep"),
  };
  const exit = c.sealed
    ? undefined
    : {
        socket: continueTransfer(run.b),
        port: passageAttachment("escape", "escape.exit", run.b, "sweep"),
      };
  return {
    c,
    length,
    run,
    point,
    vector,
    half,
    walk,
    apron,
    center,
    sill,
    crown,
    shoulder,
    stations,
    entry,
    exit,
  };
}
export type EscapePlan = ReturnType<typeof planEscapeGallery>;
