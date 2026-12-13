import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  GenerationGateway,
  type GenerationIR,
  type LocalId,
  type Role,
} from "@scenurgy/contracts";
import { nativeGroundFixture, type SiteStyle } from "@scenurgy/settlement-pack";
import { blockPremisesLimit, frontierSide } from "@scenurgy/settlement-pack/frontier";
import { siteAuthority, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  projectProviderAlternatives,
  rolePopulations,
  type ProviderAlternative,
  type ProviderTrial,
} from "@scenurgy/solver";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import { sidewalkFixtureEdition } from "../../site/sidewalk-fixtures.edition";
import { siteForLock } from "../../site-installation";
import { isCurrent } from "../retained-portals/custody";
import { openSidewalkRead, type SidewalkAddress } from "../sidewalk-receiver";
import {
  fixturePageLimit,
  fixtureRoleLimit,
  groupVergeEdition,
  type FixturePlacement,
} from "./contract";
import { fixtureSitePrefix } from "./custody";
import { vergeInventory, vergeWindow, type VergeSelectionWindow } from "./selection-demand";
import { fitFixtureSpace, inspectFixtureSelection, separateVerge } from "./stock";

const edition = "signed-sidewalk-verge-selection/1";
const limits = {
  inventory: 1024,
  reads: 48,
  measures: 96,
  nodes: 1024,
  proofs: 4,
} as const;
type Meter = { -readonly [K in keyof typeof limits]: number };
type Offer = ProviderAlternative;
type Fit = NonNullable<ReturnType<typeof fitFixtureSpace>>;
type WitnessBody = NonNullable<Awaited<ReturnType<typeof inspectFixtureSelection>>>[number];

/** An advisory plan, not a World binding or a silent operation grant. Callers
 * cannot pass it to the writer. The evidence depends on both actual native
 * tiers, the preserved pavement, and the complete original owner census. */
export interface VergeSelection {
  readonly edition: typeof edition;
  readonly intent: string;
  readonly window: NonNullable<ReturnType<typeof vergeWindow>>;
  readonly style?: SiteStyle;
  readonly groups: readonly { readonly role: LocalId; readonly ids: readonly LocalId[] }[];
  readonly placements: readonly FixturePlacement[];
  readonly bodies: readonly Omit<WitnessBody, "physical">[];
}

type Result = ProviderTrial<VergeSelection>;
/** Extra custody used only when rebuilding an explicit review in the same
 * realm. The old advisory witness's version, serializable shape and digest
 * are unchanged: the physical seal intentionally has no World owner. */
type QualifiedSelection = ProviderTrial<{
  readonly advisory: VergeSelection;
  readonly physical: readonly Pick<WitnessBody, "role" | "provider" | "type" | "physical">[];
}>;
function unresolved(
  reason: Extract<Result, { kind: "Unresolved" }>["reason"],
): Extract<Result, { kind: "Unresolved" }> {
  return { kind: "Unresolved", reason };
}

function offers(kit: SiteInstallation, scope: GenerationIR["context"], role: Role) {
  // Treat a declared concrete stock type as an exact output, not an invitation
  // to substitute a more specific construction. A design pin is independently
  // matched against the trusted recipe before the physical probe is offered.
  const exact = kit.stock.rows.some((row) => row.type === role.type && nativeGroundFixture(row));
  return projectProviderAlternatives(
    kit.metadata,
    scope,
    role.type,
    { maxInspected: 128, maxOffers: 16, ...(exact && { output: role.type }) },
    ({ provider, type }) => {
      const row = kit.stock.offer(provider, type);
      return row &&
        !row.water &&
        !row.graphOperation &&
        !row.socketOperation &&
        nativeGroundFixture(row)
        ? role.design === undefined || row.design === role.design
          ? {}
          : "RejectedAssignment"
        : "Unsupported";
    },
  );
}

class Limit extends Error {}
interface Choice {
  readonly placement: FixturePlacement;
  readonly offer: Offer;
  readonly space: Fit;
}

/** @param journal - Original immutable-cut retained Site (warm or recovered root).
 * @param command - Ordinary admitted typed roles, optional `site:count` and
 * `site:include`, not hand-picked coordinates or a commit attempt.
 * @param input - One existing signed street, hard band and clearances.
 * @param signal - Application read lifetime; no stale partial bodies returned.
 * @param observation - Optional app-owned telemetry parent, no raw payloads logged.
 * @returns A bounded independently rebuilt witness, not a World writer proposal. */
export async function selectSidewalkVerge(
  journal: WorldJournal,
  command: string,
  input: VergeSelectionWindow,
  signal: AbortSignal,
  observation?: OperationObservation,
): Promise<Result> {
  const result = await qualifySidewalkVerge(journal, command, input, signal, observation);
  return result.kind === "Witness" ? { kind: "Witness", value: result.value.advisory } : result;
}

/** Fresh measurement for explicit author review; public detached previews
 * carry exactly the old serialized advisory subset. */
export async function qualifySidewalkVerge(
  journal: WorldJournal,
  command: string,
  input: VergeSelectionWindow,
  signal: AbortSignal,
  observation?: OperationObservation,
): Promise<QualifiedSelection> {
  const span = observation?.child("site.sidewalk.verge.selection");
  const spent: Meter = { inventory: 0, reads: 0, measures: 0, nodes: 0, proofs: 0 };
  let reusedSeats = 0;
  const debit = (meter: keyof Meter, units = 1) => {
    if (spent[meter] + units > limits[meter]) throw new Limit();
    spent[meter] += units;
  };
  const snap = journal.snapshot();
  const current = () => isCurrent(journal, snap, signal);
  let status = "Failure";
  try {
    const result = await select();
    status = result.kind === "Unresolved" ? result.reason : result.kind;
    return result;
  } catch (error) {
    if (!current()) {
      status = "Stale";
      return unresolved("Stale");
    }
    if (error instanceof Limit) {
      status = "BudgetExceeded";
      return unresolved("BudgetExceeded");
    }
    throw error;
  } finally {
    span?.finish(signal.aborted ? "cancelled" : status === "Failure" ? "error" : "ok", status, {
      "scenurgy.fixture.inventory": spent.inventory,
      "scenurgy.fixture.seats": spent.reads,
      "scenurgy.fixture.seat_reuses": reusedSeats,
      "scenurgy.fixture.measured": spent.measures,
      "scenurgy.fixture.assignments": spent.nodes,
      "scenurgy.fixture.proofs": spent.proofs,
    });
  }

  async function select(): Promise<QualifiedSelection> {
    if (!current()) return unresolved("Stale");
    const { head } = snap;
    const authorizedWindow = vergeWindow(input);
    const fixtureEdition = sidewalkFixtureEdition(head.catalog);
    if (!authorizedWindow || !groupVergeEdition(fixtureEdition) || head.revision !== 1)
      return unresolved("Unsupported");
    const window = authorizedWindow;
    const kit = await siteForLock(head.catalog);
    const gateway = new GenerationGateway(kit.metadata, siteAuthority(head, kit));
    let ticket;
    try {
      ticket = await gateway.admit(command);
    } catch (error) {
      if (error instanceof ContractFault)
        return unresolved(
          error.code === "BudgetExceeded" ? "BudgetExceeded" : "RejectedAssignment",
        );
      throw error;
    }
    if (!current()) return unresolved("Stale");
    if (ticket.kind !== "Admitted") return unresolved("Unsupported");
    const { ir, hash } = ticket,
      inventory = vergeInventory(ir, kit, fixtureEdition === 4);
    if (!inventory) return unresolved("Unsupported");
    const { bounds, style } = inventory;
    const prefix = fixtureSitePrefix(journal, snap);
    if (!prefix) return unresolved("IncompleteContext");
    const source = prefix.surface;
    const read = await openSidewalkRead(prefix.source, signal);
    const addresses = read?.vergeAddresses(
      window.zone,
      inventory.bounds,
      window.sides,
      window.clearWidthMm,
    );
    if (!current()) return unresolved("Stale");
    if (!read || !addresses) return unresolved("IncompleteContext");
    if (style) {
      const [street, other] = read.vergeStreets(bounds);
      if (!street || other || street.zone !== window.zone) return unresolved("IncompleteContext");
    }
    if (!addresses.length) return unresolved("SearchExhausted");
    const boundRead = read,
      stations = addresses,
      selectedEdition = fixtureEdition;
    // The street and both indexed pavement tiers do not depend on the role,
    // its seed or the chosen count. Reuse only the exact station/side in the
    // currently open page under this read lifetime. Its receivers share one
    // pair of page buffers; forget them before opening another page.
    const seats = new Map<string, Awaited<ReturnType<typeof boundRead>>>();
    let seatPage: string | undefined;
    async function seat(address: SidewalkAddress) {
      const page = address.at.map((n) => Math.floor(n / frontierSide)).join(":");
      if (page !== seatPage) {
        seats.clear();
        seatPage = page;
      }
      const key = [...address.at, address.side].join(":");
      if (seats.has(key)) {
        reusedSeats++;
        return seats.get(key);
      }
      debit("reads");
      const lease = await boundRead(address);
      if (current()) seats.set(key, lease);
      return lease;
    }

    // The cache contains only chosen footprint summaries, never geometry, and
    // is fenced to this source. Inventories can reuse already measured choices.
    const measured = new Map<string, readonly Choice[]>();
    const seedFor = new Map<LocalId, number>();
    const key = (r: Role) => [r.id, r.type, r.design ?? ""].join("/");
    const seenOffers = new Map<string, ReturnType<typeof offers>>();
    const counts = rolePopulations(
      inventory.ir,
      inventory.multiplicities,
      fixtureRoleLimit(selectedEdition),
      (n) => {
        debit("inventory", n);
      },
    );
    let incomplete = false;
    for (;;) {
      let entry;
      try {
        entry = counts.next();
      } catch (error) {
        if (error instanceof RangeError) throw new Limit();
        throw error;
      }
      if (entry.done) break;
      const rowDomains = entry.value.ir.entities.map((r) => {
        const id = key(r);
        let available = seenOffers.get(id);
        if (!available) {
          available = offers(kit, ir.context, r);
          seenOffers.set(id, available);
        }
        return { r, available };
      });
      if (rowDomains.some(({ available }) => available.kind === "Unresolved")) {
        if (
          rowDomains.some(
            ({ available: o }) => o.kind === "Unresolved" && o.reason === "BudgetExceeded",
          )
        )
          throw new Limit();
        incomplete = true;
        continue;
      }
      const domains = rowDomains.flatMap(({ r, available }) =>
        available.kind === "Ready" ? [{ r, offers: available.offers }] : [],
      );
      // Place the tightest provider domains first. An unfitting station for
      // one role is not a rejection of a sibling provider or count vector.
      domains.sort((a, b) => a.offers.length - b.offers.length || (a.r.id < b.r.id ? -1 : 1));
      const chosen: Choice[] = [];
      const proof = await bind(0);
      if (!current()) return unresolved("Stale");
      if (proof)
        return {
          kind: "Witness",
          value: freezeData({
            advisory: {
              edition,
              intent: hash,
              window,
              ...(style && { style }),
              groups: entry.value.groups.map(({ role, ids }) => ({ role, ids })),
              placements: proof.placements,
              bodies: proof.bodies.map(
                ({ role, source, provider, type, pose, occupied, chargedBytes, seal }) => ({
                  role,
                  source,
                  provider,
                  type,
                  pose,
                  occupied,
                  chargedBytes,
                  seal,
                }),
              ),
            },
            physical: proof.bodies.map(({ role, provider, type, physical }) => ({
              role,
              provider,
              type,
              physical,
            })),
          }),
        };

      async function bind(
        index: number,
      ): Promise<{ placements: FixturePlacement[]; bodies: WitnessBody[] } | undefined> {
        if (!current()) return;
        const role = domains[index];
        if (!role) {
          if (!chosen.length) return;
          debit("proofs");
          const placements = chosen.map(({ placement }) => placement);
          const bodies = await inspectFixtureSelection(
            journal,
            snap,
            kit,
            hash,
            { bounds, placements, ...(style && { style }) },
            signal,
            new Map(chosen.map(({ placement, offer }) => [placement.role, offer])),
            selectedEdition,
          );
          return bodies ? { placements, bodies } : undefined;
        }
        for (const address of stations) {
          debit("nodes");
          for (const option of await choices(role.r, role.offers, address, domains.length)) {
            const { source } = option.space.measured;
            const page = source.page.join(":");
            if (
              chosen.filter((c) => c.space.measured.source.page.join(":") === page).length >=
                fixturePageLimit(3) ||
              chosen.some((c) => !separateVerge(option.space, c.space))
            )
              continue;
            chosen.push(option);
            const proof = await bind(index + 1);
            if (proof || !current()) return proof;
            chosen.pop();
          }
        }
        return undefined;
      }
    }
    return unresolved(incomplete ? "IncompleteContext" : "SearchExhausted");

    async function choices(
      r: Role,
      available: readonly Offer[],
      address: SidewalkAddress,
      count: number,
    ) {
      // Counts can differ between vectors, so a larger rejected inventory
      // cannot cache denial of a smaller complete group.
      const k = [key(r), ...address.at, address.side, count].join("/");
      const cached = measured.get(k);
      if (cached) return cached;
      const found: Choice[] = [];
      measured.set(k, found);
      const lease = await seat(address);
      if (
        !current() ||
        !lease?.freePageBytes ||
        lease.source.terrain !== source.owner ||
        lease.source.recipe !== source.recipe.digest ||
        lease.zoneOwners + count > lease.zoneLimit ||
        lease.signedOwners + count > blockPremisesLimit
      )
        return found;
      let seed = seedFor.get(r.id);
      if (seed === undefined) {
        const draw = await canonicalHash({ edition, seed: ir.effectiveSeed, role: r.id });
        seed = parseInt(draw.slice(0, 8), 16) & 0x7fff_ffff;
        seedFor.set(r.id, seed);
      }
      const placement: FixturePlacement = {
        role: r.id,
        capability: r.type,
        address,
        seed,
        clearWidthMm: window.clearWidthMm,
        edgeInsetMm: window.edgeInsetMm,
        headroomMm: window.headroomMm,
        verge: window.verge,
      };
      for (const offer of available) {
        if (!current()) return found;
        debit("measures");
        const body = lease.measure({
          ...placement,
          exactProvider: offer.provider,
          exactType: offer.type,
          ...(style && { style }),
        });
        const space = body && fitFixtureSpace(bounds, body);
        if (space?.verge && space.otherClear) found.push({ placement, offer, space });
      }
      return found;
    }
  }
}

/** @param expected - Untrusted saved witness, never used to instruct placement.
 * @returns True only when this exact input and current retained census reproduce
 * all selected roles, measured shapes, provider pins and SDK geometry seals. */
export async function verifySidewalkVergeSelection(
  journal: WorldJournal,
  command: string,
  window: VergeSelectionWindow,
  expected: VergeSelection,
  signal: AbortSignal,
) {
  const result = await selectSidewalkVerge(journal, command, window, signal);
  return result.kind === "Witness" && canonicalJson(result.value) === canonicalJson(expected);
}
