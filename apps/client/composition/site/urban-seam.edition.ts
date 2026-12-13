import type { SiteEditionLink } from "./editions";

/** Separate reader for the station-phase-safe page partition. This is not
 * an automatic layout deployment, an upgrade of the current installation or
 * permission to use a sibling service's subdivision grant. */
export const urbanSeamCatalog = "75ac9fc40b738f2adaff5150ef5b54aaab00f04cc7037c8c973ddebad74d93ee";

/** Separate opt-in edition for support measured from the real indexed body.
 * The earlier page-seam reader must keep its original fit test and order. */
export const urbanSupportCatalog =
  "8a7086ee174e3488488e9b14c0f1c9ece4ae424d8e84d956a97e2c444b39d501";

/** Pinned separately: a recipient of the former frontage support contract
 * cannot be asked to accept the new face-partition or doorway authority. */
export const urbanLateralCatalog =
  "1cd34762801d8d67570df08be1fe12f93044397e4787233a99952ca9324511a4";
/** Public road geometry is pinned separately from the parcel contract. */
export const urbanLeadCatalog = "c27dc0b9d23a42dcbae9702714927a31be3dab14cb929ff511d12df8966c3947";
/** Same street geometry; one cumulative author can retain unchanged page proofs. */
export const urbanCapacityCatalog =
  "c7ad0189f008fda2f49c5a74c30526e44770f38e0183a75553103416d0543ddc";
/** Bounded distribution of mandatory entrance addresses, not extra rights. */
export const urbanSpacingCatalog =
  "a9b6e52a77a69172454200800590fab917bf4ecdca20e33d44ef864cf31e8647";
/** Same authorities; both sides now admit an independently measured minimum. */
export const urbanWallShareCatalog =
  "1b18ed1c4185c40e0c5322c85cbd7a47e9b41b64565ecce009b973c2a1af77af";
/** Surveyed integer normals require a new exact receiver, not a widened archive. */
export const urbanBearingCatalog =
  "71f390cf68bdbfdcf7cd2aad82af85fb17da35b85d9015828a2fadd3e692a253";
/** Independent street-wall interruptions require an explicit new issue. */
export const urbanGapCatalog = "19650f8381bd6d03661d1dae972ff775a281d1ffb6f4f9f37327eaa17dce3d87";
/** Bilateral public handoff, not inferred by either adjoining scope. */
export const urbanLinkCatalog = "de0c9a47dda317c0627cca725c77cebf423d7684586a4f96c4fb2f4a0040669e";
/** A bounded physical proof of the per-owner native input encoding. */
export const urbanContactCatalog =
  "70d6845840209bb32c8e204ec530a412b2382e90ef36002ced42142a21941e18";
/** Fresh paired dry terminals only. No existing lock changes permissions. */
export const collectorBankCatalog =
  "1812a53838930a75f349f89cce6cb31d2b6ee342952f5d9a01bc80633f5c5541";
type Survey =
  | "banks"
  | "contact"
  | "link"
  | "gap"
  | "bearing"
  | "seam"
  | "support"
  | "lateral"
  | "lead"
  | "capacity"
  | "spacing"
  | "share";
async function load(survey: Survey) {
  const [
    { installPinnedSiteProviders },
    {
      collectorBankSitePack,
      urbanSeamSitePack,
      urbanSupportSitePack,
      urbanLateralSitePack,
      urbanLeadSitePack,
      urbanCapacitySitePack,
      urbanSpacingSitePack,
      urbanWallShareSitePack,
      urbanBearingSitePack,
      urbanGapSitePack,
      urbanLinkSitePack,
      urbanContactSitePack,
    },
  ] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/settlement-pack/specialists/input"),
  ]);
  // A lateral cut changes the paired page contract. All subsequent
  // policies keep that contract and vary only the street provider.
  const rim = {
    support: urbanSupportSitePack,
    lateral: urbanSupportSitePack,
    lead: urbanLeadSitePack,
    capacity: urbanCapacitySitePack,
    spacing: urbanSpacingSitePack,
    share: urbanWallShareSitePack,
    bearing: urbanBearingSitePack,
    gap: urbanGapSitePack,
    link: urbanLinkSitePack,
    contact: urbanContactSitePack,
    banks: urbanContactSitePack,
  };
  // A joint crossing needs no additional building budget. Use the
  // separately measured compact commercial provider for this opt-in
  // installation only; keep every previous materializer unchanged.
  const joint = survey === "banks" || survey === "link" || survey === "contact";
  const linked = joint
    ? [(await import("@scenurgy/buildings-pack/site")).compactCommercialSiteBuildings]
    : [];
  // Keep the archived terrain and stock interpretation fixed while
  // varying only the explicitly authorized projection contract.
  return installPinnedSiteProviders(
    [
      ["blockstreet", "1.0.0"],
      ...(joint ? [] : [["built", "1.0.0"] as const]),
      ["civic-fixtures", "1.0.0"],
      ["district", "1.0.0"],
      ["feeder", "1.0.0"],
      ["feederbranches", "1.0.0"],
      ["fold", "1.0.0-4500.205.either"],
      ["furnish", "1.0.0"],
      ["habitat", "1.9.0"],
      ["hollow", "1.1.0"],
      ["karst", "1.2.0"],
      ["move", "1.0.0"],
      ["orientation", "1.0.0"],
      ["palette", "1.1.0"],
      ["parcelinfill", "1.0.0"],
      ["props", "1.0.0"],
      ["regional", "1.0.0"],
      ["rift", "1.2.0-4500.205.either.4850.38"],
      ["rooms", "1.6.0"],
      ["rural-fittings", "1.0.0"],
      ["station-fixtures", "1.0.0"],
      ["street-fixtures", "1.1.0"],
      ["streetfronts", "1.0.0"],
      ...(survey === "banks" ? [] : [["streetjunctions", "1.0.0"] as const]),
      ["streetlanes", "1.0.0"],
      ["streetribbons", "1.0.0"],
      ["streetsections", "1.0.0"],
      ["traverse", "1.0.0"],
      ["urbanblocks", "1.0.0"],
      ...(survey === "seam" ? [["urbanrims", "1.3.0"] as const] : []),
      ["utility-fixtures", "1.0.0"],
    ],
    survey === "seam"
      ? [urbanSeamSitePack]
      : [
          survey === "support" ? urbanSeamSitePack : urbanLateralSitePack,
          rim[survey],
          ...linked,
          ...(survey === "banks" ? [collectorBankSitePack] : []),
        ],
  );
}
export default [
  { catalog: collectorBankCatalog, load: () => load("banks") },
  { catalog: urbanSeamCatalog, load: () => load("seam") },
  { catalog: urbanSupportCatalog, load: () => load("support") },
  { catalog: urbanLateralCatalog, load: () => load("lateral") },
  { catalog: urbanLeadCatalog, load: () => load("lead") },
  { catalog: urbanCapacityCatalog, load: () => load("capacity") },
  { catalog: urbanSpacingCatalog, load: () => load("spacing") },
  { catalog: urbanWallShareCatalog, load: () => load("share") },
  { catalog: urbanBearingCatalog, load: () => load("bearing") },
  { catalog: urbanGapCatalog, load: () => load("gap") },
  { catalog: urbanLinkCatalog, load: () => load("link") },
  { catalog: urbanContactCatalog, load: () => load("contact") },
] satisfies readonly SiteEditionLink[];
