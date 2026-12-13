import type { RegionKit } from "./contracts";

// Private to this JavaScript realm. The weak reference cannot retain an
// installation after its World, tab or Worker is retired. A matching lock
// identifies the sender's bytes, never a receiver's right to interpret them.
// Catalog.lock is read-only in TypeScript. Remember its admission value
// as well: equality against a subsequently edited property is not a pin.
type DenseEdition = "dense-pages" | "dense-author" | "dense-mix";
type BlockEdition =
  | "urban-footprint"
  | "urban-contact"
  | "urban-link"
  | "urban-gap"
  | "urban-bearing"
  | "urban-wall-share"
  | "urban-spacing"
  | "urban-capacity"
  | "urban-lead"
  | "urban-support"
  | "urban-continuity"
  | "urban-walks"
  | "urban-axes"
  | "urban-rims"
  | "urban-pairs"
  | "street-junctions"
  | "street-lanes"
  | "street-fronts"
  | "street-ribbons"
  | "block-streets"
  | "urban-blocks"
  | "street-sections"
  | "parcel-infill";
type Capability = "paired" | BlockEdition | DenseEdition;
export const denseReadNamespace = "densepages",
  denseAuthorNamespace = "denseauthor";
interface Identity {
  readonly lock: string;
  readonly capability: Capability;
}
const linked = new WeakMap<RegionKit, Identity>();
// Side grants are orthogonal to the strongest street geometry edition:
// a receiver can install either the cardinal or oblique street reader.
const gradeLinks = new WeakMap<RegionKit, string>();
const lateralLinks = new WeakMap<RegionKit, string>();
const seamLinks = new WeakMap<RegionKit, string>();
const bankLinks = new WeakMap<RegionKit, string>();
const branching = new WeakMap<RegionKit, string>();

function note(kit: RegionKit, capability: Capability) {
  if (!Object.isFrozen(kit) || linked.has(kit)) throw Error("Regional installation is not sealed");
  linked.set(kit, Object.freeze({ lock: kit.metadata.lock, capability }));
}

function installed(kit: RegionKit | undefined, catalog: unknown, capability: Capability) {
  if (!kit || typeof catalog !== "string" || kit.metadata.lock !== catalog) return false;
  const permit = linked.get(kit);
  return permit?.lock === catalog && permit.capability === capability;
}

/** @param kit - Just-frozen result of the local installer, *after* verifying
 * all four providers by implementation identity. Not a public pack export. */
export function noteConnector(kit: RegionKit): void {
  note(kit, "paired");
}

/** @param kit - Realm-local installed implementation, not part of the DTO.
 * @param catalog - Explicit sender lock from the correlated command.
 * @returns Whether this receiver can read a paired approach and avenue.
 * Even a shallow spread of a real installation is not that installation.
 * This does not attest to any survey, contact or generated geometry. */
export function installedConnector(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "paired");
}

/** @param kit - Installer-sealed dense edition.
 * @param edition - Exact combination of regional vocabulary and page reader/writer. */
export function noteDensePages(kit: RegionKit, edition: DenseEdition): void {
  note(kit, edition);
}

/** @returns Whether this exact kit owns the bounded multi-premise read format.
 * A copied pin, flag or packet never enables the decoder in another realm. */
export function installedDensePages(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "dense-pages") || installedDenseAuthor(kit, catalog);
}

/** @returns Whether this exact installation may submit an independently
 * verified plural recipe. Read authority never implies author authority. */
export function installedDenseAuthor(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "dense-author") || installed(kit, catalog, "dense-mix");
}

/** @param kit - Local issuer, never a packet or its claimed edition.
 * @param catalog - Independently admitted catalog.
 * @returns Authority for several distinct obligations to share one exact signed box. */
export function installedMixedFrontages(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "dense-mix") || installedBlockStreets(kit, catalog);
}

/** @param kit - Locally linked reader and writer. An exterior street can
 * cross several signed pages. Only the explicit subdivision grant may
 * spend a second owner slot on an independently checked page.
 * @param edition - The strongest member of the validated dependency chain.
 * No author command or receiver DTO selects this constructor.
 * @param sideGrade - Exact installed page reader, not authored consent.
 * @param split - Local stock slicing and verification implementation.
 * @param banks - Exact independent outward dry-arm authority.
 * @param lateral - Independent registered mouth and side-cut reader. */
export function noteBlockStreets(
  kit: RegionKit,
  edition: BlockEdition,
  sideGrade = false,
  split = false,
  lateral = false,
  banks = false,
): void {
  note(kit, edition);
  if (banks) bankLinks.set(kit, kit.metadata.lock);
  if (sideGrade) gradeLinks.set(kit, kit.metadata.lock);
  if (lateral) lateralLinks.set(kit, kit.metadata.lock);
  if (split) seamLinks.set(kit, kit.metadata.lock);
}

/** @param kit - Installed implementation, never a wire flag.
 * @param catalog - Full matching Stage1 lock.
 * @returns Permission to commission the dry shoulders on a fresh signed survey. */
export function installedCollectorBanks(kit: RegionKit | undefined, catalog: unknown) {
  return !!kit && bankLinks.get(kit) === catalog && installedUrbanPairs(kit, catalog);
}

/** @param kit - Exact realm-local receiver. @param catalog - Correlated lock.
 * @returns Whether lateral common grading may be admitted at all. */
export function installedSharedGrade(kit: RegionKit | undefined, catalog: unknown): boolean {
  return !!kit && gradeLinks.get(kit) === catalog && installedUrbanPairs(kit, catalog);
}

/** @param kit - Exact linked stock issuer. @param catalog - Correlated lock.
 * @returns True only when a home-page doorway can be checked against a lateral seam. */
export function installedSideSeam(kit: RegionKit | undefined, catalog: unknown): boolean {
  return (
    !!kit &&
    lateralLinks.get(kit) === catalog &&
    installedPageSeam(kit, catalog) &&
    installedUrbanSupport(kit, catalog)
  );
}

/** @param kit - Independent signed projection reader. @param catalog - Correlated lock.
 * @returns Whether this receiver can partition a measured native lot. */
export function installedPageSeam(kit: RegionKit | undefined, catalog: unknown): boolean {
  return !!kit && seamLinks.get(kit) === catalog && installedSharedGrade(kit, catalog);
}

/** @param kit - Receiver, not a serialized kit. @param catalog - Correlated lock.
 * @returns Authority for an independently verified signed block grid. */
export function installedBlockStreets(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "block-streets") || installedUrbanBlocks(kit, catalog);
}

/** @param kit - Actual installation. @param catalog - Correlated sender lock.
 * @returns Authorization for an extended directory and verified rigid variants. */
export function installedUrbanBlocks(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-blocks") || installedParcelInfill(kit, catalog);
}

/** @param kit - Exact installation. @param catalog - Original lock.
 * @returns Whether the writer may use page-aware constrained land ordering. */
export function installedParcelInfill(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "parcel-infill") || installedStreetSections(kit, catalog);
}

/** @param kit - Receiver-owned installation. @param catalog - Admitted lock.
 * @returns Whether this deployment owns the full-width dry street profile. */
export function installedStreetSections(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "street-sections") || installedStreetRibbons(kit, catalog);
}

/** @param kit - Sealed local installer. @param catalog - Correlated immutable lock.
 * @returns Whether a full-width signed section may replace a simple bend. */
export function installedStreetRibbons(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "street-ribbons") || installedStreetFronts(kit, catalog);
}

/** @param kit - Installed signed writer. @param catalog - Its accepted lock.
 * @returns Permission to emit and check a distinct metric building pose. */
export function installedStreetFronts(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "street-fronts") || installedStreetLanes(kit, catalog);
}
/** @param kit - Locally sealed receiver. @param catalog - Exact linked edition.
 * @returns True only for a working signed two-way collector implementation. */
export function installedStreetLanes(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "street-lanes") || installedStreetJunctions(kit, catalog);
}

/** @param kit - Realm-local reader. @param catalog - Correlated request pin.
 * @returns Authority to pair independently authored motor street widths. */
export function installedStreetJunctions(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "street-junctions") || installedUrbanPairs(kit, catalog);
}

/** @param kit - Sealed local implementation. @param catalog - Independently resolved lock.
 * @returns Whether the recipient may apply explicit subdivision grants to its
 * own verified street domains. Never confers the unrelated legacy dense role. */
export function installedUrbanPairs(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-pairs") || installedUrbanRims(kit, catalog);
}

/** @param kit - Local authority, not a serialized flag. @param catalog - Exact admitted lock.
 * @returns Whether a bounded polygon may restrict streets and grading. */
export function installedUrbanRims(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-rims") || installedPromenade(kit, catalog);
}

/** @param kit - Actual linked provider. @param catalog - Exact original lock.
 * @returns Permission to authorize a swept frontage and native landings. */
export function installedPromenade(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-axes") || installedPromenadeWalk(kit, catalog);
}

/** @param kit - Exact linked reader. @param catalog - Original command lock.
 * @returns Whether a signed measured walk and its entrance flares are admitted. */
export function installedPromenadeWalk(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-walks") || installedUrbanContinuity(kit, catalog);
}

/** @param kit - Locally admitted installation. @param catalog - Independently bound sender.
 * @returns Permission to interpret the optional gap-balancing policy.
 * Earlier plans keep their original proposal sequence. */
export function installedUrbanContinuity(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-continuity") || installedUrbanSupport(kit, catalog);
}

/** @param kit - Actual, locally linked native reader. @param catalog - Bound World lock.
 * @returns Permission to measure a facade against a pad using native support points. */
export function installedUrbanSupport(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-support") || installedPublicLead(kit, catalog);
}

/** @param kit - Realm-local construction authority. @param catalog - Exact wire lock.
 * @returns Whether this recipient can verify a finite public alignment. */
export function installedPublicLead(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-lead") || installedUrbanCapacity(kit, catalog);
}

/** @param kit - Original host recipient. @param catalog - Bound wire lock.
 * @returns Permission for add-one dense admission under an unchanged physical domain. */
export function installedUrbanCapacity(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-capacity") || installedUrbanSpacing(kit, catalog);
}

/** @param kit - Realm-local installation. @param catalog - Bound request lock.
 * @returns Permission to compare measured adjacent street-wall gaps.
 * The preceding edition retains its exact one-door ranking and work cost. */
export function installedUrbanSpacing(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-spacing") || installedUrbanWallShare(kit, catalog);
}

/** @param kit - Locally approved writer and independent receiver.
 * @param catalog - The command's issuer. @returns Whether native street-wall
 * coverage may be required in this exact world. A recipe tag is not enough. */
export function installedUrbanWallShare(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-wall-share") || installedUrbanBearing(kit, catalog);
}

/** @param kit - Sealed local recipient. @param catalog - Sender's lock.
 * @returns Whether the real survey, rather than a legacy chord denominator,
 * may determine the discrete normal written onto an installed plot. */
export function installedUrbanBearing(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-bearing") || installedUrbanGap(kit, catalog);
}

/** @param kit - Linked local policy. @param catalog - Sender's exact lock.
 * @returns Whether a command can limit the largest unbuilt frontage. */
export function installedUrbanGap(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-gap") || installedUrbanLink(kit, catalog);
}

/** @param kit - Exact received installation. @param catalog - Authoritative lock.
 * @returns Permission to negotiate one mutual transverse public route. */
export function installedUrbanLink(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-link") || installedUrbanContact(kit, catalog);
}

/** @param kit - Locally sealed issuer of the same page and contact contract.
 * @param catalog - Original World authorization, not an asserted packet width.
 * @returns Permission for an uncut rigid frontage to prove its contact index stride. */
export function installedUrbanContact(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-contact") || installedUrbanFootprint(kit, catalog);
}

/** @param kit - Actual locally sealed installation. @param catalog - Full sender lock.
 * @returns Authority to read the ground-plan dimensions of native signed stock. */
export function installedUrbanFootprint(kit: RegionKit | undefined, catalog: unknown): boolean {
  return installed(kit, catalog, "urban-footprint");
}

/** @param kit - Local installation selected for the exact command catalog.
 * @returns True when its signed resource format lacks matching authoring
 * authority. A copied reader cannot mint power by omitting its reader flag. */
export function denseReadOnly(kit: RegionKit): boolean {
  return (
    !!(
      kit.metadata.packPin?.(denseReadNamespace) || kit.metadata.packPin?.(denseAuthorNamespace)
    ) && !installedDenseAuthor(kit, kit.metadata.lock)
  );
}

/** @param kit - Frozen locally installed feeder and shared-trunk descriptors.
 * Old disjoint readers, copied kits and received locks cannot issue a new grant. */
export function noteFeederBranches(kit: RegionKit): void {
  if (!Object.isFrozen(kit) || branching.has(kit))
    throw Error("Shared feeder installation is not sealed");
  branching.set(kit, kit.metadata.lock);
}

/** @param kit - The locally selected installation.
 * @returns Whether this exact receiver can interpret shared road custody. */
export function installedFeederBranches(kit: RegionKit): boolean {
  const lock = branching.get(kit);
  return lock !== undefined && lock === kit.metadata.lock;
}
