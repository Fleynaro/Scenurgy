import { canonicalHash, ContractFault, freezeData, type DurableId } from "@scenurgy/contracts";
import { siteRoot, type Cell, type SitePlan } from "@scenurgy/settlement-pack";
import {
  decodeIndexedLiteralSiteAperture,
  nominateIndexedLiteralSiteAperture,
  projectIndexedLiteralSiteAperture,
} from "@scenurgy/settlement-pack/transport/literal-world";
import {
  measurePavementEnd,
  type PavementEndProfile,
  type PavementEndProof,
} from "@scenurgy/settlement-pack/transport/pavement-end";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { copySheet, sheetHashes } from "../../rendering/site/transport/streams";
import { bundledSite } from "../site-installation";
import { readIndexedRoadSite } from "./grade-replay";

type Measured = Extract<PavementEndProof, { kind: "Measured" }>;
type Choice = readonly [Cell, Cell];

/** A read-only selection, not coordinates of new stock. Width is a literal
 * contact requirement and cannot change the retained pavement or pavement ID. */
export interface SitePavementEndDemand {
  readonly stations: Choice;
  readonly widthMm: number;
  readonly headroomMm: number;
}

export interface SitePavementEndRecord {
  /** A content address of this measured end; deliberately not a DurableId. */
  readonly end: string;
  /** Original published address inside this Site footprint. */
  readonly station: Cell;
  readonly profile: PavementEndProfile;
  readonly scope: Measured["scope"];
}

export interface SitePavementEnds {
  readonly kind: "Measured";
  /** Exact ordinary World scope, retained birth and binding. Both separately
   * measured ends are parts of this ONE source owner, never fake entities. */
  readonly origin: {
    readonly world: DurableId;
    readonly timeline: DurableId;
    readonly catalog: string;
    readonly revision: number;
    readonly birth: number;
    readonly carrier: DurableId;
    readonly frame: DurableId;
    readonly recipe: string;
  };
  readonly ends: readonly [SitePavementEndRecord, SitePavementEndRecord];
  readonly digest: string;
}

type Refusal = {
  readonly kind: "Rejected";
  readonly reason:
    | "Unsupported"
    | "InvalidSource"
    | "BudgetExceeded"
    | "Profile"
    | "Blocked"
    | "Stale";
};
const refuse = (reason: Refusal["reason"]): Refusal => ({ kind: "Rejected", reason });
const issued = new WeakMap<
  SitePavementEnds,
  {
    readonly journal: WorldJournal;
    readonly current: () => boolean;
    readonly meshes: readonly [Measured, Measured];
  }
>();
const axis = (p: number) => (p === 1 || p === 3 ? (0 as const) : (2 as const));
const outward = (p: number) => (p >= 2 ? (-1 as const) : (1 as const));

/** Detach the finite request before awaiting any source. A malformed
 * external pointer cannot select long arrays or alias a single end twice. */
function pair(value: unknown): Choice | undefined {
  if (!Array.isArray(value) || value.length !== 2) return;
  const [a, b] = value as readonly unknown[];
  const station = (p: unknown): p is Cell =>
    Array.isArray(p) &&
    p.length === 2 &&
    p.every((v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v < 47);
  if (!station(a) || !station(b) || (a[0] === b[0] && a[1] === b[1])) return;
  return [
    [a[0], a[1]],
    [b[0], b[1]],
  ];
}

/** One existing free end and its potential exact stock station. Measurement
 * and proposed joins remain separate, and this nomination can't write. */
export function nominateSitePavementEnd(
  plan: SitePlan,
  station: Cell,
  widthMm: number,
  headroomMm: number,
  gradePermille = 1000,
) {
  const address = nominateIndexedLiteralSiteAperture(plan, {
    station,
    widthMm,
    headroomMm,
    gradePermille,
    landingMm: 1000,
  });
  const aperture = address && decodeIndexedLiteralSiteAperture(address.key);
  if (!aperture) return;
  const selected = projectIndexedLiteralSiteAperture(plan, aperture, gradePermille);
  if (!selected) return;
  const profile: PavementEndProfile = {
    rimM: selected.literal.fromM,
    axis: axis(aperture.turn),
    outward: outward(aperture.turn),
    bedM: selected.literal.bedM,
    widthMm,
    headroomMm,
  };
  return { profile, nextMm: selected.literal.toMm };
}

/** Read two actual owner-local ends of an ordinary committed Standard road
 * without choosing a connecting path. No fabricated land, foreign owner drop
 * or implicit permission to create or move a lane. Reissue on replay rather
 * than trusting a saved scalar address to stand for the original native mesh.
 * @param journal - Exact current or cold World, owned by the host.
 * @param demand - Two independently nominated stations and hard section bounds.
 * @param signal - Lifetime of the authorized read.
 * @returns Both authenticated end records, or no read at all. */
export async function observeStandardPavementEnds(
  journal: WorldJournal,
  demand: SitePavementEndDemand,
  signal: AbortSignal,
): Promise<SitePavementEnds | Refusal> {
  signal.throwIfAborted();
  const { widthMm, headroomMm } = demand;
  const stations = pair(demand.stations);
  if (!stations) return refuse("Profile");
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const kit = await bundledSite();
  signal.throwIfAborted();
  if (!current()) return refuse("Stale");
  if (head.catalog !== kit.metadata.lock) return refuse("Unsupported");
  try {
    const [owner, second] = view.byType(siteRoot, undefined, 2);
    const carrier = owner && view.asset(owner.id);
    const batch = owner && journal.birthBatch(owner.id);
    if (
      !owner ||
      owner.status !== "live" ||
      second ||
      !carrier ||
      !batch ||
      batch.catalog !== head.catalog ||
      carrier.recipe.catalog !== head.catalog ||
      journal.batchAtRevision(batch.revision) !== batch
    )
      return refuse("InvalidSource");
    const found = await readIndexedRoadSite(journal, kit, current, signal, true);
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    if (!found) return refuse("InvalidSource");

    const { plan, sheets, obstructions } = found;
    const expected = new Set([carrier.owner, ...plan.placed.map(({ id }) => "site:" + id)]);
    const occupancy = view.occupancy(carrier.frame, 100);
    if (
      occupancy.reservations.length ||
      occupancy.assets.length !== expected.size ||
      occupancy.assets.some(({ owner }) => !expected.has(owner))
    )
      return refuse("InvalidSource");

    const origin = {
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      revision: head.revision,
      birth: batch.revision,
      carrier: carrier.owner,
      frame: carrier.frame,
      recipe: carrier.recipe.digest,
    };
    async function read(station: Cell) {
      // Reuse the existing bounded literal nomination; it only establishes a
      // potential address. It cannot prove continuity, grade, clearance or soil.
      const candidate = nominateSitePavementEnd(plan, station, widthMm, headroomMm);
      if (!candidate) return refuse("Profile");
      const { profile } = candidate;
      const proof = measurePavementEnd(profile, sheets.path, sheets.ground, signal);
      if (proof.kind !== "Measured")
        return refuse(proof.reason === "BudgetExceeded" ? "BudgetExceeded" : "Blocked");
      const { scope } = proof;
      // Both true native/visible ordinary stock and ownerless scenery appear
      // in this census. Bounds are conservative and cannot authorize a void
      // inside an unobserved structure at another height.
      if (
        obstructions.some(({ span }) =>
          ([0, 1, 2] as const).every(
            (k) => span.min[k] < scope.max[k] && span.max[k] > scope.min[k],
          ),
        )
      )
        return refuse("Blocked");
      const end = await canonicalHash({
        version: "site-pavement-end/v1",
        origin,
        station,
        profile,
        scope,
        pavement: await sheetHashes(proof.pavement),
        ground: await sheetHashes(proof.ground),
      });
      return { proof, record: { end, station, profile, scope } };
    }
    const [a, b] = stations;
    const one = await read(a);
    if ("kind" in one) return one;
    if (!current()) return refuse("Stale");
    const two = await read(b);
    if ("kind" in two) return two;
    if (!current()) return refuse("Stale");
    if (
      one.record.end === two.record.end ||
      ([0, 2] as const).every(
        (k) =>
          one.record.scope.min[k] < two.record.scope.max[k] &&
          one.record.scope.max[k] > two.record.scope.min[k],
      )
    )
      return refuse("Profile");

    const ends = [one.record, two.record] as const;
    const digest = await canonicalHash({ version: "site-pavement-ends/v1", origin, ends });
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    const result: SitePavementEnds = freezeData({ kind: "Measured", origin, ends, digest });
    issued.set(result, { journal, current, meshes: [one.proof, two.proof] });
    return result;
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    if (
      (error instanceof ContractFault || error instanceof WorldFault) &&
      error.code === "BudgetExceeded"
    )
      return refuse("BudgetExceeded");
    return refuse("InvalidSource");
  }
}

/** @param journal - Same original source. @param pair - The exact live pair,
 * not its JSON/cold copy. @returns Distinct disposable excerpts for a trusted
 * verifier only. The object cannot authenticate a new binding or lease. */
export function readStandardPavementEndStreams(journal: WorldJournal, pair: SitePavementEnds) {
  const view = issued.get(pair);
  if (!view || view.journal !== journal || !view.current()) return;
  const copy = ({ pavement, ground }: Measured) => ({
    pavement: copySheet(pavement),
    ground: copySheet(ground),
  });
  return [copy(view.meshes[0]), copy(view.meshes[1])] as const;
}
