import { hillsideAssessment, shoulderAssessment } from "./hillside";
import { habitatStation, highlandStation } from "@scenurgy/nature-pack/landscape";
import { siteRoot } from "../../semantics/site-stock";
import type { SiteProviderPack } from "./installation";

/** Original 1.0 profile. Its provider and height samples are sufficient for
 * historical replay; there was no plant or shoreline finish in that edition. */
export const basinSitePack: SiteProviderPack = {
  namespace: "habitat",
  version: "1.0.0",
  symbols: [
    {
      id: "habitat:basin",
      kind: "provider",
      label: "Watershed relief and cover",
      outputs: [siteRoot],
    },
  ],
  recipes: [],
  landscape: { provider: "habitat:basin", version: "1.0.0", sample: habitatStation },
};

/** New explicit installation, never an in-place edit of the old catalog. */
export const habitatSitePack: SiteProviderPack = {
  ...basinSitePack,
  version: "1.1.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.1.0",
    sample: habitatStation,
    finish: "woodland/v1",
  },
};

/** Ordered through-stream grades. Neither old field is silently re-issued. */
export const headwaterSitePack: SiteProviderPack = {
  ...habitatSitePack,
  version: "1.2.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.2.0",
    sample: habitatStation,
    finish: "woodland/v1",
    drainage: "headwaters/v1",
  },
};

/** Same survey and grade, with bounded shared-edge shoreline clipping.
 * Keep the first headwater release independently installable for recovery. */
export const riparianSitePack: SiteProviderPack = {
  ...headwaterSitePack,
  version: "1.2.1",
  landscape: {
    provider: "habitat:basin",
    version: "1.2.1",
    sample: habitatStation,
    finish: "woodland/v1",
    drainage: "headwaters/v2",
  },
};

/** A sibling of the riparian profile, not an upgrade of an existing World.
 * The same roots support a different, observable needle silhouette; foliage
 * is optical even where the unchanged woody contact has no triangle. */
export const evergreenSitePack: SiteProviderPack = {
  ...riparianSitePack,
  version: "1.2.2",
  landscape: {
    provider: "habitat:basin",
    version: "1.2.2",
    sample: habitatStation,
    finish: "woodland/v2",
    drainage: "headwaters/v2",
  },
};

/** Profile the dry upland around an elevated channel without changing
 * the original release's clips, water seats, apron or route obligations. */
export const foothillSitePack: SiteProviderPack = {
  ...riparianSitePack,
  version: "1.3.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.3.0",
    sample: habitatStation,
    finish: "woodland/v1",
    drainage: "headwaters/v2",
    shoulder: "upland/v1",
  },
};

/** Dry ridges and the new Nature growth reader travel as one authenticated
 * field. Do not reinterpret the old basin, evergreen or foothill catalogues. */
export const highlandSitePack: SiteProviderPack = {
  ...foothillSitePack,
  version: "1.4.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.4.0",
    sample: highlandStation,
    finish: "woodland/v3",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
  },
};

/** A full clustered crown around the same admitted stems and crags.
 * Hard samples, station draws and distant silhouettes remain unchanged;
 * an old world does not inherit new geometry or paging boundaries. */
export const subalpineSitePack: SiteProviderPack = {
  ...highlandSitePack,
  version: "1.5.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.5.0",
    sample: highlandStation,
    finish: "woodland/v4",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
  },
};

/** The same station field, cover and hydraulic grades as 1.5, with a
 * separately measured transition inside steep, straight, free wet reaches.
 * A retained catalogue never picks up a different optical surface by name. */
export const cascadeSitePack: SiteProviderPack = {
  ...subalpineSitePack,
  version: "1.6.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.6.0",
    sample: highlandStation,
    finish: "woodland/v4",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
  },
};

/** Same sovereign field and cascade as 1.6. Resolve close optical sprays
 * inside the old wood envelope, without changing distant or rigid facets. */
export const plumeSitePack: SiteProviderPack = {
  ...cascadeSitePack,
  version: "1.7.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.7.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
  },
};

/** Let the diagonal ridge relax towards its two measured cross slopes.
 * The same triangles carry plant roots, walking and vision at every LOD. */
export const contourSitePack: SiteProviderPack = {
  ...plumeSitePack,
  version: "1.8.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.8.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
  },
};

/** Issue the same surveyed earth and occupants as 1.8. Only the vertical
 * contact of jittered cover on the signed half-quad lines may change.
 * Keep 1.8 independently readable; this is not a camera LOD decision. */
export const seatedSitePack: SiteProviderPack = {
  ...contourSitePack,
  version: "1.9.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.9.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
    rootSeat: "halves/v1",
  },
};

/** The same measured ground and signed population as 1.9, with branch
 * envelopes conditioned on the actual upslope pressure at each collar. */
export const hillsideSitePack: SiteProviderPack = {
  ...seatedSitePack,
  version: "1.10.0",
  assessments: [hillsideAssessment],
  landscape: {
    provider: "habitat:basin",
    version: "1.10.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
    rootSeat: "halves/v1",
    crownFit: 1,
  },
};

/** Opt-in 1.11 dry fan. The public canopy limits are unchanged. */
export const shoulderSitePack: SiteProviderPack = {
  ...hillsideSitePack,
  version: "1.11.0",
  assessments: [shoulderAssessment],
  landscape: {
    provider: "habitat:basin",
    version: "1.11.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
    rootSeat: "halves/v1",
    crownFit: 1,
    crownFan: "sectors/v1",
  },
};

/** Opt-in 1.12 foot-safe fluting of bounded dry cliffs. All 1.11
 * sectors remain a conservative upper envelope for the same crown proof. */
export const runnelSitePack: SiteProviderPack = {
  ...shoulderSitePack,
  version: "1.12.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.12.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
    rootSeat: "halves/v1",
    crownFit: 1,
    crownFan: "sectors/v1",
    runnel: 1,
  },
};

/** Fit the archived native mineral shells to the same dry bearing fans.
 * The provider owns one metric burial depth, not a camera-dependent offset. */
export const beddedSitePack: SiteProviderPack = {
  ...runnelSitePack,
  version: "1.13.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.13.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
    rootSeat: "halves/v1",
    crownFit: 1,
    crownFan: "sectors/v1",
    runnel: 1,
    rockBurial: 0.28,
  },
};

/** Keep the aggregate station and its pressure exactly as surveyed.
 * Only the offset grass strips receive independent dry soil bearings. */
export const rootedSitePack: SiteProviderPack = {
  ...beddedSitePack,
  version: "1.14.0",
  landscape: {
    provider: "habitat:basin",
    version: "1.14.0",
    sample: highlandStation,
    finish: "woodland/v5",
    drainage: "headwaters/v2",
    shoulder: "upland/v2",
    cascade: "spill/v1",
    contour: 1,
    rootSeat: "halves/v1",
    crownFit: 1,
    crownFan: "sectors/v1",
    runnel: 1,
    rockBurial: 0.28,
    bladeSeat: "facet/v1",
  },
};

// Both releases use the same retained survey. Keep the shared inputs
// private rather than deriving a new contract from a public mutable pack.
const shoreProfile: NonNullable<SiteProviderPack["landscape"]> = {
  provider: "habitat:basin",
  version: "1.15.0",
  sample: highlandStation,
  finish: "woodland/v5",
  drainage: "headwaters/v2",
  shoulder: "upland/v2",
  cascade: "spill/v1",
  contour: 1,
  rootSeat: "halves/v1",
  crownFit: 1,
  crownFan: "sectors/v1",
  runnel: 1,
  rockBurial: 0.28,
  bladeSeat: "facet/v1",
  bankSeat: "clipped/v1",
};

/** Measure both shells against incident clipped dry facets, not a
 * horizontal rock cluster. No change to the authenticated water profile. */
export const shoreSitePack: SiteProviderPack = {
  ...rootedSitePack,
  version: "1.15.0",
  landscape: { ...shoreProfile },
};

/** Extend first-ring freeboard through exterior bends. The retained
 * hydrograph, signed channel and existing land contracts stay separate. */
export const bendSitePack: SiteProviderPack = {
  ...shoreSitePack,
  version: "1.16.0",
  landscape: { ...shoreProfile, version: "1.16.0", bendCollar: "diagonal/v1" },
};

/** A disjoint public outlet no longer strands a distant stream at a
 * submerged dry corner. No extra permission on road or parcel pages. */
export const screenedBankSitePack: SiteProviderPack = {
  ...bendSitePack,
  version: "1.17.0",
  landscape: { ...shoreProfile, version: "1.17.0", bendCollar: "screened/v2" },
};

/** Extend the same eight dry sectors to the woody understory. The
 * approval for water, dry road and protected ledges remains separate. */
export const thicketSitePack: SiteProviderPack = {
  ...screenedBankSitePack,
  version: "1.18.0",
  landscape: {
    ...shoreProfile,
    version: "1.18.0",
    bendCollar: "screened/v2",
    crownFan: "sectors/v2",
  },
};

/** The retained river, bank protection, roads and hydraulic datum are
 * untouched. Only free signed river bends may select a lower saddle. */
export const valleySitePack: SiteProviderPack = {
  ...thicketSitePack,
  version: "1.19.0",
  landscape: {
    ...shoreProfile,
    version: "1.19.0",
    bendCollar: "screened/v2",
    crownFan: "sectors/v2",
    valleyCourse: "guides/v1",
  },
};
