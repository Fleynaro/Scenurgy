import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import type { SiteSurveySpecialist } from "@scenurgy/settlement-pack";
import { steppedPitch } from "@scenurgy/settlement-pack/fit-out";
import { clearHeight, datum, nativeStorey, stairCount } from "./plan";
import { seatLandings, type TierPitches } from "./circulation";
import { relayStations } from "./relay";
import { supportedNetwork } from "./circuit";
import { buildWing } from "./project";
import { circulationOperation, verifyCirculation } from "./survey-network";

const middle = "rooms:middleDatum",
  top = "rooms:upperDatum";
const operations = [middle, top] as const;

// The proof starts in verifyCirculation: all ordered cuts and both
// independently connected physical fan inventories must already have
// matched the exact local Float32 levels, not an approximate envelope.
// Here, require the actual placed grade to satisfy the authored altitude
// both analytically and after the standard Skin -> Stock -> upload path.
// Neither grade nor any vertex is modified to make the equality hold.
function measure(
  { form, type, version }: SiteProviderLink,
  [lower, upper]: TierPitches,
): SiteSurveySpecialist {
  return {
    id: "rooms:deckSurvey",
    version,
    description: "Read the surveyed altitudes of two independently landed physical flights.",
    measures: operations.map((operation) => ({ operation, ownerType: type })),
    project(_request, plan, targets) {
      return {
        goals: [],
        methods: new Map(
          targets?.map(({ role, operation, key, metres, bounds }) => {
            const body = plan.placed.find((p) => p.id === role);
            const local = datum + (operation === middle ? lower : lower + upper);
            return [
              key,
              [
                {
                  id: "rooms:measureDeck",
                  cost: 0,
                  propose() {
                    if (!body) return { kind: "Unresolved", reason: "IncompleteContext" };
                    return {
                      kind: "Produced",
                      value:
                        body.form === form &&
                        body.floors === 3 &&
                        (operation === middle || operation === top) &&
                        [bounds.near, bounds.far].every(
                          ({ min, max }) => min[1] < local && local < max[1],
                        ) &&
                        body.y + local === metres,
                    };
                  },
                  verify(value) {
                    // Distinguish an algebraically valid altitude from one
                    // changed by either of the actual Float32 transfers.
                    return value === true &&
                      body &&
                      Math.fround(body.y + Math.fround(local)) === metres
                      ? true
                      : { kind: "Unresolved", reason: "RejectedAssignment" };
                  },
                },
              ],
            ];
          }),
        ),
        check: () => true,
      };
    },
  };
}

/** @param pack - Trusted closed-network installation. @param relay - The sole three-level offer to calibrate.
 * @param lowerM - Installed lower structural rise. @param upperM - Independent upper rise.
 * @returns A distinct pin for each ordered pair without multiplying the number of stock
 * rows. Preserve 31 treads on each original run. No sub-tick user values are quantized. */
export function calibrateRelay(
  pack: SiteProviderPack,
  relay: SiteProviderLink,
  lowerM: number,
  upperM: number,
): SiteProviderPack {
  const pitches: TierPitches = Object.freeze([lowerM, upperM]);
  // Keep at least the corridor's full clear opening. No over-height
  // riser, stretched run or transfer between flight budgets is allowed.
  const ticks = pitches.map((m) => {
    if (steppedPitch(m, clearHeight, nativeStorey, stairCount) !== m)
      throw RangeError("Unsupported relay pitch");
    return (m * 512) / stairCount;
  });
  const version = "1.14.0-" + ticks.join(".");
  const row: SiteProviderLink = {
    ...relay,
    version,
    build: buildWing(
      true,
      true,
      0,
      circulationOperation,
      seatLandings(relayStations),
      true,
      true,
      pitches,
    ),
    verify: (item, mesh) =>
      item.floors === 3 &&
      verifyCirculation(item, mesh, supportedNetwork, false, undefined, pitches, true),
  };
  return {
    ...pack,
    version,
    symbols: [
      ...pack.symbols,
      ...operations.map((id) => ({
        id,
        kind: "operation" as const,
        label:
          id === middle
            ? "Middle landing altitude in survey metres"
            : "Top landing altitude in survey metres",
        signature: {
          args: [
            { kind: "entity" as const },
            { kind: "number" as const, dimension: "length" as const },
          ],
          result: { kind: "boolean" as const },
        },
      })),
    ],
    recipes: pack.recipes.map((r) => (r === relay ? row : r)),
    assessments: [...(pack.assessments ?? []), measure(row, pitches)],
  };
}
