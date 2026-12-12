import { recovery } from "./recovery";
import { rhythm } from "./rhythm";
import { controls } from "./controls";
import { handwork } from "./handwork";
import { conversation } from "./conversation";
import type { MotionPreset } from "@scenurgy/asset-sdk";
import { traversal } from "./traversal";

/** One listing for provider discovery, editing, captures and integration tests. */
export const presets: readonly MotionPreset[] = [
  ...traversal,
  ...conversation,
  ...handwork,
  ...controls,
  ...rhythm,
  ...recovery,
];
