/** Source identity measured in the checkout, never supplied by the manifest. */
export interface Checkout {
  /** Full commit resolved from HEAD, never a mutable branch label. */
  readonly revision: string;
  /** Digest of the actual package-lock bytes in the working tree. */
  readonly dependencyLockSha256: string;
}

/** Diagnostic vocabulary shared by the parser, evidence policy and machine consumers. */
export type BlockerCode =
  | "InvalidArguments"
  | "DirtyCheckout"
  | "CheckoutUnavailable"
  | "ToolchainUnavailable"
  | "NodeProfileMismatch"
  | "MissingManifest"
  | "InvalidManifestJson"
  | "ManifestNotBoundedFile"
  | "ManifestChangedDuringRead"
  | "ManifestUnreadable"
  | "InvalidManifest"
  | "CandidateMismatch"
  | "InvalidBuildPin"
  | "InvalidDeclaration"
  | "DuplicateDeclaration"
  | "UnmappedGate"
  | "MissingGate"
  | "MissingAssertion"
  | "WrongEvidenceKind"
  | "OverlappingPropertyFixtures"
  | "MissingSuite"
  | "InvalidObservation"
  | "UnexpectedObservation"
  | "DuplicateObservation"
  | "StaleEvidence"
  | "EvidencePinMismatch"
  | "NoPassingCases"
  | "MissingObservation"
  | "UnauthenticatedObservation"
  | "AuthorityUnavailable"
  | "ReleaseProfilesNotWired"
  | "AssertionCatalogIncomplete";

/** A stable machine-readable blocker; the key identifies the affected gate or assertion/profile. */
export interface Blocker {
  readonly code: BlockerCode;
  readonly key: string;
}

/** Read-only inputs assembled by the CLI; tests can supply these without a Git checkout or browser. */
export interface ReleaseInputs {
  readonly checkout?: Checkout;
  readonly scripts: ReadonlySet<string>;
  readonly manifest?: unknown;
  readonly blockers: readonly Blocker[];
}

/** A structural declaration is not an executed assertion, still less an authorized release verdict. */
export interface PreflightReport {
  readonly status: "pending";
  readonly checkout: Checkout | null;
  readonly declaredAssertionProfiles: number;
  readonly blockers: readonly Blocker[];
}

type ObjectData = Readonly<Record<string, unknown>>;
type EvidenceKind =
  | "automated"
  | "reviewed-architecture"
  | "reviewed-visual"
  | "physical-mobile"
  | "configured-adapter";

/** One proposed assertion in one profile, not a grant of authority for either. */
interface Requirement {
  /** Source suite, historical gate ID and stable assertion slug, in that order. */
  readonly id: string;
  readonly profile: string;
  /** A Stage 1 subset must not masquerade as its complete later-milestone capability. */
  readonly scope: "full" | "stage1";
  readonly oracle: string;
  readonly fixture: string;
  /** Versioned content packs; the package manager lock alone does not identify authored assets. */
  readonly packLockSha256: string;
  /** Pre-scoring profile body; a stable display name does not prove identical conditions. */
  readonly profileSha256: string;
  readonly kind: EvidenceKind;
}

/** A declaration must point to a bounded, identifiable version, not prose or executable shell input. */
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9.:_/-]{0,126}$/;
const assertionId = /^([a-z][a-z-]*)\/([A-Za-z0-9-]+)\/[a-z0-9][a-z0-9-]{0,79}$/;
const digest = /^[a-f0-9]{64}$/;
const rowLimit = 4096;

/** Non-maintenance suite entries required by Stage 1 §9. Names are inspected, never executed from a manifest. */
const suiteScripts = [
  "typecheck",
  "lint",
  "test:docs",
  "test:unit",
  "test:integration",
  "test:property",
  "test:coverage",
  "test:browser",
  "test:builder",
  "test:visual",
  "test:perf",
];

/** @param last Final inclusive gate number. @returns Consecutive numbers starting at one. */
function through(last: number): number[] {
  return Array.from({ length: last }, (_, index) => index + 1);
}

/** @param suite Source plan namespace. @param prefix Its historical gate prefix. @param numbers Applicable gate numbers. @returns Independent gate names. */
function family(suite: string, prefix: string, numbers: readonly number[]): string[] {
  return numbers.map((n) => `${suite}/${prefix}${String(n).padStart(2, "0")}`);
}

// This floor is independent of the submitted manifest. Entries sharing "V02" in different source
// plans remain different obligations. Covering an ID here does not certify every assertion inside it.
const gateFloor = new Set([
  ...family("generation", "G", through(24)),
  ...family("goal-driven", "GD", through(6)),
  ...family("quality", "Q", through(5)),
  ...family("gui", "UI", through(7)),
  ...family("presets", "GP", through(5)),
  ...family("materials", "MAT", through(8)),
  ...family("physics", "PHY", through(5)),
  ...family("presets", "P", through(10)),
  ...family("spatial", "SL", through(10)),
  ...family("builder", "B", through(15)),
  ...family("ecs", "E", [2, 4, 5, 8, 9, 13]),
  ...family("catalog", "V", [...through(10), 13, 14, 15, 16, 17, 18]),
  ...family("vision", "V", [1, 2, 3, 4, 7, 8, 10, 13]),
  ...family("destruction", "D", [1, 2, 3, 4, 5, 7, 9, 10]),
  ...family("semantic", "case", [2, 3, 4, 5, 6, 7, 10, 14, 15, 16]),
  ...family("narrative", "NS", [2, 3, 7, 10, 11, 14]),
  ...["A", "B", "C", "D", "E", "M", "N", "O"].map((part) => `e2e/E2E-001-${part}`),
]);

// Cohort identities are requirements on independent evidence. Actual requests, counts,
// property oracles and future challenge fixtures belong to the profile and review.
const developmentProperties = "goal-driven/GD03/development-properties";
const unseenProperties = "goal-driven/GD03/unseen-properties";

// Split a few indispensable assertions out of their parent gates immediately. In particular, an
// emulated performance case and a reviewed real phone run may share a gate, but are not fungible.
const anchors = new Map<string, EvidenceKind>([
  ["goal-driven/GD01/chained-goal-closure", "automated"],
  ["goal-driven/GD02/independent-provider-substitution", "automated"],
  ["goal-driven/GD03/novel-scoped-composition", "automated"],
  [developmentProperties, "automated"],
  [unseenProperties, "automated"],
  ["goal-driven/GD04/failed-first-alternative", "automated"],
  ["goal-driven/GD05/cumulative-work-limits", "automated"],
  ["goal-driven/GD06/architecture-review", "reviewed-architecture"],
  ["generation/G01/metric-equivalence", "automated"],
  ["generation/G02/shared-first-genesis", "automated"],
  ["generation/G11/cancel-duplicate", "automated"],
  ["generation/G11/unchanged-receipt", "automated"],
  ["generation/G13/revision-precondition", "automated"],
  ["generation/G14/partial-dependencies", "automated"],
  ["catalog/V02/new-type", "automated"],
  ["vision/V02/two-panes", "automated"],
  ["generation/G05/independent-pack-installation", "automated"],
  ["generation/G21/joined-window", "automated"],
  ["materials/MAT04/exposed-substrate", "automated"],
  ["generation/G24/physical-mobile", "physical-mobile"],
  ["quality/Q03/reviewed-views", "reviewed-visual"],
  ["presets/GP02/configured-text-adapter", "configured-adapter"],
]);

/** @param value Untrusted JSON value. @returns True only for a JSON object, never an array or null. */
function object(value: unknown): value is ObjectData {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param value Untrusted wire field. @param pattern Field grammar. @returns True if the field has that wire type and spelling. */
function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === "string" && pattern.test(value);
}

/** @param value Untrusted manifest collection. @returns True only for bounded JSON arrays. */
function rows(value: unknown): value is readonly unknown[] {
  return Array.isArray(value) && value.length <= rowLimit;
}

/** @param raw Untrusted assertion row. @returns Its validated declaration, or no declaration on malformed metadata. */
function requirement(raw: unknown): Requirement | undefined {
  if (!object(raw)) return undefined;
  const { id, profile, scope, oracle, fixture, kind, packLockSha256, profileSha256 } = raw;
  if (
    !matches(id, assertionId) ||
    !matches(profile, identifier) ||
    (scope !== "full" && scope !== "stage1") ||
    !matches(oracle, identifier) ||
    !matches(fixture, identifier) ||
    !matches(packLockSha256, digest) ||
    !matches(profileSha256, digest) ||
    (kind !== "automated" &&
      kind !== "reviewed-architecture" &&
      kind !== "reviewed-visual" &&
      kind !== "physical-mobile" &&
      kind !== "configured-adapter")
  ) {
    return undefined;
  }
  return { id, profile, scope, oracle, fixture, kind, packLockSha256, profileSha256 };
}

/** @param row Independent assertion and profile. @returns An unambiguous join key; '@' is not admitted in either component. */
function rowKey(row: Pick<Requirement, "id" | "profile">): string {
  return row.id + "@" + row.profile;
}

/** @param id Valid suite-qualified assertion. @returns Its owning suite/gate, not the unqualified middle ID. */
function gate(id: string): string {
  return id.slice(0, id.lastIndexOf("/"));
}

/**
 * Compare observations to independently measured checkout identity and the manifest's declarations.
 * No report bytes, commands, fingerprints or claims supplied here can confer release authority.
 * @param inputs Current checkout, local scripts and untrusted JSON (if present).
 * @returns The complete preflight blockers. An incomplete implementation deliberately has no release-pass variant.
 */
export function inspectStage1(inputs: ReleaseInputs): PreflightReport {
  const blockers: Blocker[] = [...inputs.blockers];
  const add = (code: BlockerCode, key: string): void => {
    blockers.push({ code, key });
  };
  const declarations = new Map<string, Requirement>();
  const declaredGates = new Set<string>();
  const declaredAnchors = new Set<string>();
  const developmentFixtures = new Set<string>();
  const unseenFixtures = new Set<string>();

  // These are capabilities not provided by this revision, not checkboxes a manifest can turn on.
  add("AssertionCatalogIncomplete", "release/assertion-mapping");
  add("ReleaseProfilesNotWired", "release/local-suites");
  add("AuthorityUnavailable", "goal-driven/GD06/architecture-review");
  add("AuthorityUnavailable", "generation/G24/physical-mobile");
  add("AuthorityUnavailable", "quality/Q03/reviewed-views");
  add("AuthorityUnavailable", "presets/GP02/configured-text-adapter");
  for (const script of suiteScripts) if (!inputs.scripts.has(script)) add("MissingSuite", script);
  const finish = (): PreflightReport => ({
    status: "pending",
    checkout: inputs.checkout ?? null,
    declaredAssertionProfiles: declarations.size,
    blockers,
  });

  const manifest = inputs.manifest;
  if (manifest === undefined) {
    // A missing file and an I/O failure have distinct diagnostics emitted by the reader.
    return finish();
  }
  if (
    !object(manifest) ||
    manifest.version !== 1 ||
    !object(manifest.candidate) ||
    !rows(manifest.assertions) ||
    !rows(manifest.observations)
  ) {
    add("InvalidManifest", "manifest");
    return finish();
  }
  const candidate = manifest.candidate;
  if (
    inputs.checkout === undefined ||
    candidate.revision !== inputs.checkout.revision ||
    candidate.dependencyLockSha256 !== inputs.checkout.dependencyLockSha256
  ) {
    add("CandidateMismatch", "manifest/candidate");
  }
  // Build bytes are an additional declared pin, not interchangeable with the Git commit. Verifying
  // their provenance is future release work; do not trust a matching pair of self-declared hashes.
  if (!matches(candidate.buildSha256, digest))
    add("InvalidBuildPin", "manifest/candidate/buildSha256");

  for (const [index, raw] of manifest.assertions.entries()) {
    const row = requirement(raw);
    if (!row) {
      add("InvalidDeclaration", `manifest/assertions/${String(index)}`);
      continue;
    }
    const key = rowKey(row);
    if (!gateFloor.has(gate(row.id))) {
      add("UnmappedGate", key);
      continue;
    }
    if (declarations.has(key)) {
      add("DuplicateDeclaration", key);
      continue;
    }
    declarations.set(key, row);
    if (row.id === developmentProperties) developmentFixtures.add(row.fixture);
    if (row.id === unseenProperties) unseenFixtures.add(row.fixture);
    declaredGates.add(gate(row.id));
    const expectedKind = anchors.get(row.id);
    if (expectedKind === row.kind) declaredAnchors.add(row.id);
    else if (expectedKind !== undefined) add("WrongEvidenceKind", key);
  }
  // The oracle and generator can be shared, but running the same declared input cohort
  // under a second display name or worker profile cannot establish unseen composition.
  for (const fixture of unseenFixtures) {
    if (developmentFixtures.has(fixture)) add("OverlappingPropertyFixtures", fixture);
  }
  for (const id of gateFloor) if (!declaredGates.has(id)) add("MissingGate", id);
  for (const id of anchors.keys()) if (!declaredAnchors.has(id)) add("MissingAssertion", id);

  const seen = new Set<string>();
  for (const [index, raw] of manifest.observations.entries()) {
    const row = requirement(raw);
    if (!row || !object(raw)) {
      add("InvalidObservation", `manifest/observations/${String(index)}`);
      continue;
    }
    const key = rowKey(row);
    if (seen.has(key)) {
      add("DuplicateObservation", key);
      continue;
    }
    seen.add(key);
    const expected = declarations.get(key);
    if (!expected) {
      add("UnexpectedObservation", key);
      continue;
    }
    if (
      !inputs.checkout ||
      raw.revision !== inputs.checkout.revision ||
      raw.dependencyLockSha256 !== inputs.checkout.dependencyLockSha256 ||
      raw.buildSha256 !== candidate.buildSha256
    ) {
      add("StaleEvidence", key);
      continue;
    }
    if (
      row.kind !== expected.kind ||
      row.scope !== expected.scope ||
      row.fixture !== expected.fixture ||
      row.oracle !== expected.oracle ||
      row.profileSha256 !== expected.profileSha256 ||
      row.packLockSha256 !== expected.packLockSha256
    ) {
      add("EvidencePinMismatch", key);
      continue;
    }
    if (
      !matches(raw.artifactSha256, digest) ||
      typeof raw.cases !== "number" ||
      !Number.isSafeInteger(raw.cases) ||
      raw.cases <= 0 ||
      raw.verdict !== "passed"
    ) {
      add("NoPassingCases", key);
      continue;
    }
    // Matching metadata can identify an artifact worth reviewing. It cannot attest what ran on a
    // physical device, that a reviewer actually opened an image, or even that an executable passed.
    add("UnauthenticatedObservation", key);
  }
  for (const key of declarations.keys()) if (!seen.has(key)) add("MissingObservation", key);
  return finish();
}
