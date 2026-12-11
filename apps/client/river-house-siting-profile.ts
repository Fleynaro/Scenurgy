import { freezeData } from "@scenurgy/contracts";

/** Pin both the support/contact algorithm and its coordinate interpretation in the house catalog. */
export const riverHouseSitingVersion = "settlement:river-house-siting/v1";

/** This is a host's required envelope, not a measurement of a shell. A new shell must still
 * demonstrate that its submitted faces/colliders fit this envelope and really leave the passage
 * open. The older four-role edition neither imports nor silently inherits these decisions. */
export const riverHouseSitingProfile = freezeData({
  version: riverHouseSitingVersion,
  frontage: "-x",
  /** The finished level matches the emitted terrain and the pavement exactly; no implicit step. */
  maxStepMm: 0,
  /** Keep the reference roof on the parcel while leaving a finite exterior connector. */
  westInsetMm: 1000,
  shellDepthMm: 6000,
  shellHalfWidthMm: 4000,
  roofOverhangMm: 500,
  doorHalfWidthMm: 750,
  doorClearHeightMm: 2250,
} as const);
