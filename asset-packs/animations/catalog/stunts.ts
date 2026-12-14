import type { MotionPreset } from "@scenurgy/asset-sdk";
import { aerials } from "./stunt-aerials";

/** Full-body studies, supplied to the same catalog-independent motion provider. */
export const stunts: readonly MotionPreset[] = [...aerials];
