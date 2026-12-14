import type { AttachmentPort } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { CutList } from "../shared/stock";
import { handType, symbol, substances, type Finish, type HandProp, type Role } from "./identity";
export type { Detail } from "../shared/stock";

/** Deck and object both use a finished-surface frame. +Y points up, +Z points
 * from the prop to the operator, and positive yaw swings +Z toward +X. */
export function handMount(kind: HandProp): AttachmentPort {
  return {
    id: parseLocalId("deck", "/hand"),
    part: parseLocalId(kind, "/hand"),
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    contract: symbol("deckMount"),
    version: 1,
    tolerance: 0.001,
    required: true,
  };
}
/** A cut list with this family's closed vocabulary; no per-room logic. */
export class Workshop extends CutList<HandProp, Role, Finish> {
  constructor(kind: HandProp, size: Vec3) {
    super(kind, size, { type: handType, symbol, mount: handMount, substances });
  }
}
