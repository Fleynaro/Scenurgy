import { parseSymbol } from "@scenurgy/contracts";

/** @param suffix - Local name in this setting's vocabulary. @returns Its qualified catalog identity. */
export const starKey = (suffix: string) => parseSymbol("star-wars:" + suffix, "");

/** Repeatable design edition used by both manifest discovery and recipe admission. */
export const arclightDesign = starKey("arclight-v1");
