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
  const { fallMm, gradePermille, bank, throatMm, talus, throatFit, floorFit } = parameters;
  // The earlier broad and narrow grants are still exact replay readers.
  // A new namespace lets a director request either entrance in one world.
  const namespace = talus === undefined ? "fold" : "rift";
  const type = talus === undefined ? "fold:LowerGallery" : "rift:NarrowDescent";
  const form = namespace + ":Sink";
  const provider = namespace + ":incise";
  const contract = Object.freeze({
    fallMm,
    gradePermille,
    bank,
    ...(talus === undefined ? {} : { talus }),
    ...(throatFit === undefined ? {} : { throatFit }),
    ...(floorFit === undefined ? {} : { floorFit }),
    ...(throatMm === undefined ? {} : { throatMm }),
  });
  // Tied sides have the same footprint and neither has placement priority.
  const shape = routeDescent(contract, 0);
  const version =
    talus !== undefined
      ? (floorFit === "phase/v1" ? "1.4.0-" : throatFit === "metric/v1" ? "1.3.0-" : "1.2.0-") +
        [fallMm, gradePermille, bank, throatMm, talus].join(".")
      : throatMm === undefined
        ? "1.0.0-" + [fallMm, gradePermille, bank].join(".")
        : "1.1.0-" + [fallMm, gradePermille, bank, throatMm].join(".");
  return {
    namespace,
    version,
    symbols: [
      {
        id: type,
        kind: "type",
        label:
          talus === undefined
            ? "Reach an overlapping lower gallery"
            : "Rock-lined cleft into a lower gallery",
        parents: ["site:Explore"],
      },
      {
        id: form,
        kind: "type",
        label:
          talus === undefined
            ? "Dry folded subterranean passage"
            : "Weathered dry subterranean passage",
        parents: [type],
      },
      {
        id: provider,
        kind: "provider",
        label: "Descend beneath a retained shelf",
        outputs: [form],
      },
    ],
    usage: {
      [type]:
        "Demand a supported descent from an upper cave to a physically overlapping lower cave. Both are reached through one dry surface entrance.",
      [form]:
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
            " mm.") +
        (talus === undefined
          ? ""
          : " Leave a narrow throat and distribute up to " +
            String(talus) +
            " loose boulders on the flank beds."),
    },
    recipes: [
      {
        form,
        type: form,
        provider,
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
        services: [type, "site:Explore"],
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

/** A measured dry throat and detached mineral stock; this is an alternative,
 * not a new shape secretly emitted under a previously signed profile. */
export const cleftSitePack = descentSitePack({
  fallMm: 4500,
  gradePermille: 205,
  bank: "either",
  throatMm: 4850,
  talus: 38,
});
