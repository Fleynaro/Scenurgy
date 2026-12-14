import { freezeData } from "@scenurgy/contracts";
import type { RestContract } from "@scenurgy/generation/rest";
import { interior } from "./stock";

/** The usable pad is smaller than the geometric slab: leave room for the
 * bevel, a backrest and the forward offset at the minimum chair dimensions.
 * Changing posture is opt-in and never changes an archived stock recipe. */
export const joinerySeat = freezeData({
  contract: interior("seatedPose"),
  version: 1,
  posture: "seated",
  patch: [0.3, 0.2],
} as const satisfies RestContract);
