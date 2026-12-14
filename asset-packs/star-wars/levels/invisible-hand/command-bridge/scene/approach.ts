import type { AttachmentPort } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { verifyRouteJoin } from "../../observation-route/placement";
import { buildTransferCorridor, type TransferControls } from "../../transfer-corridors";

interface BridgeDoor {
  readonly socket: Socket;
  readonly port: AttachmentPort;
}

/** Fit the native corridor to a load-bearing, unsealed aft opening.
 * Only the connection at this end is claimed; do not create an imaginary
 * route to the hangar or the observation deck from a standalone bridge. */
export async function approachCommandBridge(
  lod: 0 | 1 | 2,
  door: BridgeDoor,
  changes: Partial<TransferControls> = {},
) {
  const passage = await buildTransferCorridor(
    lod,
    { length: 6.4, ...changes, cutaway: false },
    door.socket,
  );
  const joint = verifyRouteJoin(
    "command-bridge",
    door.socket,
    passage.run,
    0,
    door.port,
    passage.construction,
  );
  return { ...passage, joint };
}
