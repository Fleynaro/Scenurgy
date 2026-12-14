import type { AttachmentPort } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { verifyRouteJoin } from "../observation-route/placement";
import { buildTransferCorridor, type TransferControls } from "../transfer-corridors";

interface MainDoor {
  readonly socket: Socket;
  readonly port: AttachmentPort;
}

/** @param lod - Only one resident geometry detail.
 * @param door - Already planned real hangar mouth with the source construction port.
 * @param changes - Independent length, turn and end profile edits admitted
 * by the same Levels kit used on the observation deck.
 * @returns A fitted corridor in ship-local coordinates. Does not claim to
 * reach another room until a second independently verified seam exists. */
export async function approachMainHangar(
  lod: 0 | 1 | 2,
  door: MainDoor,
  changes: Partial<TransferControls> = {},
) {
  const passage = await buildTransferCorridor(
    lod,
    { length: 9.6, ...changes, cutaway: false },
    door.socket,
  );
  const joint = verifyRouteJoin(
    "main-hangar",
    door.socket,
    passage.run,
    0,
    door.port,
    passage.construction,
  );
  return { ...passage, joint };
}
