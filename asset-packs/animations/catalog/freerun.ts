import type { MotionPreset } from "@scenurgy/asset-sdk";
import { bounds } from "./freerun-flight";
import { balance } from "./freerun-balance";
import { suspended } from "./freerun-bars";

/** Floor, airborne and suspended studies share the ordinary motion sampler. */
export const freerun: readonly MotionPreset[] = [...bounds, ...suspended, ...balance];
