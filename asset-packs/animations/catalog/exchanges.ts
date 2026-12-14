import type { MotionPreset } from "@scenurgy/asset-sdk";
import { flights } from "./exchanges-flight";
import { passes } from "./exchanges-passes";
import { pairs } from "./duet-staging";
import { contacts } from "./exchanges-contact";

/** Shared-clock studies of palm contact, evasions and airborne reactions. */
export const exchanges: readonly MotionPreset[] = pairs(
  [...contacts, ...passes, ...flights],
  "Stage exchanges",
);
