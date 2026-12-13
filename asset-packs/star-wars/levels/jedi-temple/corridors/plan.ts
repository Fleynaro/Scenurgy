import type { Socket } from "@scenurgy/levels-pack";
import { corridorControls, type Edits } from "./controls";

/** Native Levels clear dimensions. The surround lies entirely on our side
 * of the interface; neighbouring segments never need an extra spacer. */
export const aperture = { profile: "square", width: 2.4, height: 2.8 } as const;
export const signs = [-1, 1] as const;
export type Side = (typeof signs)[number];
/** @param edits - One registered preset plus any local overrides.
 * @returns Metre-space segment plan without meshes, +Y up, +Z down the nave.
 * A stair is inserted AFTER a landing, never on top of a reserved branch.
 * Reversal is a proper placement rotation at the upper socket; no negative
 * rises or flipped winding are needed to use the steps downhill. */
export function planTempleCorridor(edits: Edits = {}) {
  const c = corridorControls(edits),
    half = c.width / 2;
  let z = 0,
    y = 0;
  const bays = Array.from({ length: c.bays }, (_, i) => {
    const hasStair = i < c.bays - 1 && (c.repeated || i === c.bays - 2);
    const steps = hasStair ? c.steps : 0;
    const bay = {
      index: i,
      id: "bay" + String(i + 1),
      start: z,
      end: z + c.pitch,
      y,
      steps,
      nextZ: z + c.pitch + steps * c.tread,
      nextY: y + steps * c.riser,
    };
    z = bay.nextZ;
    y = bay.nextY;
    return bay;
  });
  // Each via names one *outward* room socket. A required attachment on
  // this end therefore pairs with an independently authored sweep socket.
  const sockets: Socket[] = [{ ...aperture, via: "entry", at: [0, 0, 0], yaw: -Math.PI / 2 }];
  if (!c.endDoor && !c.blindEnd)
    sockets.push({ ...aperture, via: "exit", at: [0, y, z], yaw: Math.PI / 2 });
  if (c.left) sockets.push({ ...aperture, via: "west", at: [-half, 0, c.pitch / 2], yaw: Math.PI });
  if (c.right) sockets.push({ ...aperture, via: "east", at: [half, 0, c.pitch / 2], yaw: 0 });
  return { c, bays, half, length: z, rise: y, sockets };
}
export type CorridorPlan = ReturnType<typeof planTempleCorridor>;
export type Bay = CorridorPlan["bays"][number];
