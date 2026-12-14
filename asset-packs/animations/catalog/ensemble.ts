import { teamwork } from "./ensemble-work";
import { floorStudies } from "./ensemble-floor";
import type { MotionPreset } from "@scenurgy/asset-sdk";
import { passes } from "./ensemble-passes";

export const ensemble: readonly MotionPreset[] = [...passes, ...floorStudies, ...teamwork];
