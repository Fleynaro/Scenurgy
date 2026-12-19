import type { Context } from "../contracts";

/** Old snow-only maps describe deposition, not an authored tree season. Send
 * both dials only when the new axis is provided. An explicit zero may reset
 * inherited leaf-off while retaining local snow dust on conifers. */
export function treeSeasonContext(context?: Context): Pick<Context, "winter" | "snow"> | undefined {
  if (context?.winter === undefined) return;
  return {
    winter: context.winter,
    ...(context.snow === undefined ? {} : { snow: context.snow }),
  };
}
