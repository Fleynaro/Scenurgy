import type { SiteProviderPack } from "./installation";
import { inspectThrough } from "../../builders/site/through/check";
import { buildThrough } from "../../builders/site/through/build";
import { throughParcel, type ThroughDemand } from "../../builders/site/through/route";

/** @param parameters - Exact service envelope. All dimensions and the
 * phase become part of the authenticated installation version, even if
 * the minimum rounded cells happen to coincide.
 * @returns A self-contained, dry, daylight-to-daylight passage. The
 * return court is not a second road reservation outside the lease. */
export function throughSitePack(parameters: ThroughDemand): SiteProviderPack {
  const { fallMm, gradePermille, bowMm, bedMm, bank } = parameters;
  const q = Object.freeze({ fallMm, gradePermille, bowMm, bedMm, bank });
  const parcel = throughParcel(q);
  const type = "through:DaylightTraverse",
    form = "through:Passage",
    provider = "through:cut";
  const version = "1.0.0-" + [fallMm, gradePermille, bowMm, bedMm, bank].join(".");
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
      [type]:
        "Walk down a dry grade, wind under a ridge and climb out through a different daylight portal. One public approach; the rear landing is inside the same parcel.",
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
        ".",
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
        groundJoint: "replace-graded-pad/v1",
        services: [type, "site:Explore"],
        build(s, item, width, depth, seed) {
          buildThrough(s, item, width, depth, seed, s.fine ? 16 : 8, q);
        },
        verify(item, mesh) {
          return inspectThrough(item, mesh, q).kind === "Measured";
        },
      },
    ],
  };
}
