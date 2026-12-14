import { canonicalHash, freezeData, type PlanarBounds, type Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  readEmbeddedBearingLimits,
  type EmbeddedBearingLimits,
} from "@scenurgy/settlement-pack/transport/embedded-bearing";
import { readRaisedLotLimits, type RaisedLotLimits } from "./regional-lot-bearing";

/** Explicit separate limits; knowing a slope does not authorize construction. */
export interface RegionalRetainingSelection {
  readonly road: EmbeddedBearingLimits;
  readonly lot: RaisedLotLimits;
}

export const retainedRegionalPairEdition = "site:held-raised-pair/v1";
const digestPattern = /^[a-f0-9]{64}$/u;
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** @param value - Review input before an asynchronous handoff.
 * @returns A private numeric copy, not an authorizing token. */
export function readRetainingSelection(value: unknown): RegionalRetainingSelection | undefined {
  if (!object(value) || Object.keys(value).length !== 2) return;
  const road = readEmbeddedBearingLimits(value.road),
    lot = readRaisedLotLimits(value.lot);
  return road && lot ? freezeData({ road, lot }) : undefined;
}

/** The immutable measured facts retained by a *prior* reviewed hold.
 * The associated qualification digest additionally fences the complete rank proof. */
export interface RetainedRegionalPairProfile extends RegionalRetainingSelection {
  readonly widthMm: number;
  readonly output: string;
}

/** @param raw - Exact archived profile, not a proposal or user-supplied asset record. */
export function readRetainedRegionalPairProfile(
  raw: unknown,
): RetainedRegionalPairProfile | undefined {
  if (!object(raw) || Object.keys(raw).length !== 4) return;
  const limits = readRetainingSelection({ road: raw.road, lot: raw.lot });
  const { widthMm, output } = raw;
  if (
    !limits ||
    typeof widthMm !== "number" ||
    !Number.isSafeInteger(widthMm) ||
    widthMm < 2000 ||
    widthMm > 4000 ||
    widthMm % 250 ||
    typeof output !== "string" ||
    !digestPattern.test(output)
  )
    return;
  return freezeData({ ...limits, widthMm, output });
}

/** Stream identity in one reviewed physical frame, excluding trial IDs and F11 intent.
 * The exact source/World/catalog grant is checked separately.
 * With no admission-dependent recipe key here the next command can bind this
 * evidence without circularly depending on its own canonical hash. */
export interface RegionalPairOutput {
  readonly road: {
    readonly originMm: Cell;
    readonly tiers: readonly { readonly level: number; readonly digest: readonly string[] }[];
    readonly port: {
      readonly worldMm: Vec3;
      readonly outward: Cell;
      readonly page: Cell;
      readonly widthMm: number;
      readonly headroomMm: number;
    };
  };
  readonly lot: {
    readonly originMm: Cell;
    readonly use: PlanarBounds;
    readonly from: Vec3;
    readonly to: Vec3;
    readonly tiers: readonly string[];
  };
}

/** Compare the actual independent buffers and exact port geometry, not
 * logical draft/owner names which change between detached and held preparation. */
export function regionalPairOutput(output: RegionalPairOutput) {
  const { originMm, tiers, port } = output.road;
  const { worldMm, outward, page, widthMm, headroomMm } = port;
  return canonicalHash({
    edition: retainedRegionalPairEdition,
    road: {
      originMm,
      tiers,
      port: { worldMm, outward, page, widthMm, headroomMm },
    },
    lot: output.lot,
  });
}
