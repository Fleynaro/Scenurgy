import type { SiteProviderPack } from "./installation";
import { inspectThrough } from "../../builders/site/through/check";
import { buildThrough } from "../../builders/site/through/build";
import {
  throughParcel,
  type ThroughDemand,
  type ThroughEdition,
  twoCourts,
} from "../../builders/site/through/route";

/** @param parameters - Exact service envelope. All dimensions and the
 * phase become part of the authenticated installation version, even if
 * the minimum rounded cells happen to coincide.
 * @param edition - Opt into two exclusive exterior leases. Omission
 * retains the original internal return and the complete 1.0 lock.
 * @returns A self-contained, dry, daylight-to-daylight passage. */
export function throughSitePack(
  parameters: ThroughDemand,
  edition?: ThroughEdition,
): SiteProviderPack {
  const opposed = twoCourts(edition);
  const { fallMm, gradePermille, bowMm, bedMm, bank } = parameters;
  const q = Object.freeze({ fallMm, gradePermille, bowMm, bedMm, bank });
  const parcel = throughParcel(q);
  const type = "through:DaylightTraverse",
    form = "through:Passage",
    provider = "through:cut";
  const version =
    (edition === "alcove/v1" ? "1.2.0-" : opposed ? "1.1.0-" : "1.0.0-") +
    [fallMm, gradePermille, bowMm, bedMm, bank].join(".");
  return {
    namespace: "through",
    version,
    symbols: [
      {
        id: type,
        kind: "type",
        label: "Traverse a dry ridge between daylight openings",
        parents: ["site:Explore"],
      },
      { id: form, kind: "type", label: "Meandering underground passage", parents: [type] },
      { id: provider, kind: "provider", label: "Incise a daylight return", outputs: [form] },
    ],
    usage: {
      [type]: opposed
        ? "Traverse a dry ridge between two independently leased, level exterior stations. Address rear (-Z) or front (+Z) explicitly with a named surface connection."
        : "Walk down a dry grade, wind under a ridge and climb out through a different daylight portal. One public approach; the rear landing is inside the same parcel.",
      [form]:
        "Descend " +
        String(fallMm) +
        " mm, climb or descend at no more than " +
        String(gradePermille) +
        " mm/m. Each bend reaches " +
        String(bowMm) +
        " mm from the portal axis. Require a " +
        String(bedMm) +
        " mm bed; first bank: " +
        bank +
        "." +
        (edition === "alcove/v1"
          ? " A level lateral bay extends the walk 2.5 m towards the inside of one bend."
          : ""),
    },
    recipes: [
      {
        form,
        type: form,
        provider,
        version,
        width: 5,
        depth: 9,
        parcel,
        floors: 1,
        maxFloors: 1,
        water: false,
        entrance: true,
        useApproach: false,
        ...(opposed && { approaches: "opposed/v1" as const }),
        groundJoint: "replace-graded-pad/v1",
        services: [type, "site:Explore"],
        build(s, item, width, depth, seed) {
          buildThrough(s, item, width, depth, seed, s.fine ? 16 : 8, q, edition);
        },
        verify(item, mesh) {
          return inspectThrough(item, mesh, q, edition).kind === "Measured";
        },
      },
    ],
  };
}
