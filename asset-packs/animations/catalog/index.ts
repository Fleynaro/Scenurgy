import { impacts } from "./impacts";
import { crossings } from "./crossings";
import { exchanges } from "./exchanges";
import { ensemble } from "./ensemble";
import { freerun } from "./freerun";
import { duets } from "./duets";
import { stunts } from "./stunts";
import { recovery } from "./recovery";
import { rhythm } from "./rhythm";
import { controls } from "./controls";
import { handwork } from "./handwork";
import { conversation } from "./conversation";
import type { MotionPreset } from "@scenurgy/asset-sdk";
import { traversal } from "./traversal";

/** The first six suites retain their own landmark probes in motion-catalog. */
export const foundation: readonly MotionPreset[] = [
  ...traversal,
  ...conversation,
  ...handwork,
  ...controls,
  ...rhythm,
  ...recovery,
];

/** One listing for discovery, editing, captures and cross-suite checks. */
export const presets: readonly MotionPreset[] = [
  ...foundation,
  ...stunts,
  ...duets,
  ...freerun,
  ...ensemble,
  ...exchanges,
  ...crossings,
  ...impacts,
];
