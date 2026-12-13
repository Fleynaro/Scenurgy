import type { SiteProviderPack } from "./installation";
import { inspectDescent } from "../../builders/site/descent/check";
import { buildDescent } from "../../builders/site/descent/make";
import { routeDescent, type DescentDemand } from "../../builders/site/descent/route";

/** @param parameters - Integer mechanical service constraints, owned by
 * the trusted installation, not a replay-provided executable adapter.
 * @returns One independently installable folded route capability. Numeric
 * terms and the bank participate in the authenticated version even when
 * two different grades would happen to require the same minimum parcel.
 * An older karst/hollow service cannot silently become multi-level. */
export function descentSitePack(parameters: DescentDemand): SiteProviderPack {
  const { fallMm, gradePermille, bank, throatMm } = parameters;
  const contract = Object.freeze({
    fallMm,
    gradePermille,
    bank,
    ...(throatMm === undefined ? {} : { throatMm }),
  });
  // Tied sides have the same footprint and neither has placement priority.
  const shape = routeDescent(contract, 0);
  const version =
    throatMm === undefined
      ? "1.0.0-" + [fallMm, gradePermille, bank].join(".")
      : "1.1.0-" + [fallMm, gradePermille, bank, throatMm].join(".");
  return {
    namespace: "fold",
    version,
    symbols: [
      {
        id: "fold:LowerGallery",
        kind: "type",
        label: "Reach an overlapping lower gallery",
        parents: ["site:Explore"],
      },
      {
        id: "fold:Sink",
        kind: "type",
        label: "Dry folded subterranean passage",
        parents: ["fold:LowerGallery"],
      },
      {
        id: "fold:incise",
        kind: "provider",
        label: "Descend beneath a retained shelf",
        outputs: ["fold:Sink"],
      },
    ],
    usage: {
      "fold:LowerGallery":
        "Demand a supported descent from an upper cave to a physically overlapping lower cave. Both are reached through one dry surface entrance.",
      "fold:Sink":
        "Fold the walking passage to descend " +
        String(fallMm) +
        " mm at an interior design grade of at most " +
        String(gradePermille) +
        " mm per metre. Bank relative to the entrance: " +
        bank +
        ". Requires a dry approach; no ladder, shaft or water." +
        (throatMm === undefined
          ? ""
          : " Maximum width 0.75 m inside the entrance at 1.1 m eye height: " +
            String(throatMm) +
            " mm."),
    },
    recipes: [
      {
        form: "fold:Sink",
        type: "fold:Sink",
        provider: "fold:incise",
        version,
        width: 5,
        depth: 7,
        parcel: { widthM: shape.span, depthM: shape.reach },
        floors: 1,
        maxFloors: 1,
        water: false,
        entrance: true,
        useApproach: false,
        groundJoint: "replace-graded-pad/v1",
        services: ["fold:LowerGallery", "site:Explore"],
        build(s, item, width, depth, seed) {
          buildDescent(contract, s, item, width, depth, seed);
        },
        verify(item, mesh) {
          return inspectDescent(item, mesh, contract).kind === "Measured";
        },
      },
    ],
  };
}

/** The standard mechanical offer leaves handedness to the site seed. Its
 * footprint and authenticated reader come from the very same demand a
 * separately installed, steeper or deeper descending gallery would use. */
export const foldedSitePack = descentSitePack({
  fallMm: 4500,
  gradePermille: 205,
  bank: "either",
});
