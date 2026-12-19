import { provider } from "./provider";
import shortsSource from "./generated/casual02-shorts";

/** Independently removable CC0 bottoms; no starter outfit is overridden. */
export const bottomProviders = [
  provider(shortsSource,"shorts","Ara · tailored shorts",0x50433e),
] as const;
