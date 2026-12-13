import {
  GenerationGateway,
  canonicalJson,
  freezeData,
  type GenerationIR,
} from "@scenurgy/contracts";
import type { WorldHistoryReader } from "@scenurgy/world";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { checkDistricts } from "../../site/regions/binding";
import { installedCollectorBanks } from "../../site/regions/connection-identity";
import { linkChart } from "../../site/regions/cross-link";
import { denseProofWork } from "../../site/regions/dense-proof";
import { issuedCollector, planSiteFrontier } from "../../site/regions/materialization";
import { frontierSide } from "../../site/frontier";
import { verifySite } from "../../site/verify";
import { sitePathLiftM, type Cell } from "../../site/model";
import { siteAuthority } from "./catalog";
import { siteConstructiveAuthority, siteLogicalLimit } from "./constructive";
import type { SiteInstallation } from "./installation";
import { executeSiteOperation } from "./operation";
import { projectSite } from "./planning";
import { preparedDrySitePack, preparedJunctionSitePack, prepareOperation } from "./prepared-pair";
import { siteSeed } from "./typed-source";
export { preparedDrySitePack, preparedJunctionSitePack } from "./prepared-pair";

// Two equal rights over different named scopes. Pair by the complete original
// subject + shape reference + river, not by timing, sequence or a row index.
function consent(ir: GenerationIR) {
  if (
    ir.expectedRevision !== 0 ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length ||
    ir.overrides.length ||
    ir.rules.length
  )
    return;
  const banks = new Set<string>(),
    asks = new Set<string>();
  let measures: { reach: number; drop: number; maxCutMm: number } | undefined;
  for (const c of ir.constraints) {
    const e = c.expression;
    if (c.inherited || c.strength !== "hard" || e.kind !== "call") return;
    if (e.op !== "streetjunctions:bank" && e.op !== prepareOperation) continue;
    const set = e.op === prepareOperation ? asks : banks;
    const key = canonicalJson(e.args.slice(0, 3));
    if (set.has(key)) return;
    set.add(key);
    if (set === banks) continue;
    const [reachMm, dropMm, maxCutMm] = e.args
      .slice(3)
      .map((t) => (t.kind === "literal" && typeof t.value === "number" ? t.value : NaN));
    // Each plane must be expressible by the installed exact eighth-metre
    // retaining stock. A limit does not choose either construction height.
    if (
      !reachMm ||
      !dropMm ||
      !maxCutMm ||
      ![reachMm, dropMm, maxCutMm].every((n) => Number.isSafeInteger(n) && n % 125 === 0) ||
      reachMm <= 0 ||
      reachMm > 32000 ||
      dropMm < 125 ||
      dropMm > 500 ||
      dropMm + 125 > maxCutMm ||
      maxCutMm > 625
    )
      return;
    const v = { reach: reachMm / 1000, drop: dropMm / 1000, maxCutMm };
    if (measures && canonicalJson(measures) !== canonicalJson(v)) return;
    measures = v;
  }
  return asks.size === 2 && banks.size === 2 && [...asks].every((key) => banks.has(key))
    ? measures
    : undefined;
}

/** Detached comparison only. There is no route, permission object, persistent
 * earthwork or write API here. Read the whole signed dry survey from one newly
 * admitted command. Even an exact historical IR is not a fresh commission.
 * @param journal - Original unbranched empty timeline.
 * @param kit - Locally minted pair of source and ground implementations.
 * @param input - Original Director JSON, not a deserialized receipt.
 * @param signal - Caller lifetime, including all subsequent physical reads.
 * @returns Original field and a bounded measurement question; this is not evidence
 * of ground beneath any point. The recipient still needs the actual indexed pages. */
export async function reviewPreparedBand(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  input: string,
  signal: AbortSignal,
) {
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  if (
    !current() ||
    head.parent ||
    head.revision !== 0 ||
    typeof input !== "string" ||
    head.catalog !== kit.metadata.lock ||
    !installedCollectorBanks(kit, head.catalog) ||
    kit.stock.landscape?.foundationBand !== "prepared-dry/v1" ||
    ![preparedDrySitePack, preparedJunctionSitePack].every((p) =>
      kit.metadata.packPin(p.namespace)?.version.startsWith(p.version + "-"),
    )
  )
    return;
  const ticket = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(input);
  if (ticket.kind !== "Admitted" || !current()) return;
  const { ir } = ticket;
  const grant = consent(ir);
  if (!grant) return;
  // Remove only the two already consumed study terms from a private projection.
  // The normal writer never receives this projection. Every other constraint,
  // including independent building obligations, remains mandatory.
  let remaining = siteLogicalLimit;
  const closure = siteConstructiveAuthority(kit.stock).replay(
    {
      ...ir,
      constraints: ir.constraints.filter(
        (c) => !(c.expression.kind === "call" && c.expression.op === prepareOperation),
      ),
    },
    kit.metadata,
    remaining,
    (units) => {
      remaining -= units;
    },
  );
  if (remaining < 0) return;
  const prepared = projectSite(closure, kit.metadata, kit.stock, [], {
    remaining: 2_000_000,
    regions: new WeakMap(),
  });
  if (prepared.kind !== "Ready" || prepared.domains.length !== 1) return;
  const only = prepared.domains[0],
    offer = only?.[0];
  if (!offer || only.length !== 1 || offer.role !== prepared.ground || offer.item) return;
  const request = prepared.request([offer], await siteSeed(ir.effectiveSeed, kit.pin.version));
  const zones = request.frontages;
  if (!current() || request.items.length || zones?.length !== 2 || !zones.every((z) => z.bank))
    return;
  const [a, b] = zones,
    pitch = request.cellSize;
  if (
    !a?.bank ||
    !b?.bank ||
    canonicalJson(a.bank) !== canonicalJson(b.bank) ||
    !a.transverseLane ||
    b.transverseLane !== a.transverseLane ||
    grant.reach <= pitch / 2 ||
    grant.reach + 0.75 > pitch * 2 ||
    !Number.isSafeInteger(pitch * 2)
  )
    return;
  const { point, distance, axis, cross } = linkChart(a.bank.between);
  if (distance !== frontierSide + 1) return;
  const leg = (i: number): Cell => [
    Math.floor(point(i)[0] / frontierSide),
    Math.floor(point(i)[1] / frontierSide),
  ];
  const pages = freezeData([leg(0), leg(1), leg(distance)] as const);
  const mid = pages[1];
  if (!pages.every((p, i) => p[axis] === mid[axis] + i - 1 && p[cross] === mid[cross])) return;
  const center = (point(0)[cross] + 0.5 - (mid[cross] + 0.5) * frontierSide) * pitch;
  if (Math.abs(center) + pitch > (frontierSide * pitch) / 2) return;
  const audit = await executeSiteOperation(kit, request, signal);
  if (
    !current() ||
    audit.kind !== "Witness" ||
    !verifySite(request, audit.plan, kit.stock) ||
    !checkDistricts(request, audit.plan, kit, { budget: new SpatialBudget(denseProofWork), signal })
  )
    return;
  const field = planSiteFrontier(request, audit.plan, kit.stock, kit);
  if (field.kind !== "Planned" || !field.growth || pages.some((p) => field.growth?.plots(p).length))
    return;
  const bed = field.sample(...point(0)).y;
  if (
    bed !== Math.fround(bed) ||
    bed - grant.drop - 0.125 !== Math.fround(bed - grant.drop - 0.125) ||
    bed - grant.drop - 0.125 < ir.scope.min[1] ||
    bed > ir.scope.max[1]
  )
    return;
  // Keep the 750 mm apron beyond each band in its two already surveyed
  // stations too. Both pavement ends must still be issued by the original donor.
  // Check half-open custody by whole station, including the last fractional
  // piece. The opposite owner's half cannot be borrowed to complete a run.
  for (const sign of [1, -1] as const) {
    const i = sign === 1 ? 0 : distance,
      start = point(i);
    if (
      issuedCollector(field, ...start)?.junction?.arms !== 15 ||
      issuedCollector(field, ...point(i + sign))?.dryEnd !== sign
    )
      return;
    const zone = zones.find((z) => start[axis] >= z.min[axis] && start[axis] < z.end[axis]);
    if (!zone) return;
    for (let n = 1; n <= Math.ceil((grant.reach + 0.75) / pitch); n++) {
      const o = point(i + sign * n),
        s = field.sample(...o);
      if (
        o[axis] < zone.min[axis] ||
        o[axis] >= zone.end[axis] ||
        o[cross] < zone.min[cross] ||
        o[cross] >= zone.end[cross] ||
        s.y !== bed ||
        s.water ||
        s.bridge ||
        s.excluded ||
        s.rock ||
        s.vegetation ||
        s.road !== (n === 1)
      )
        return;
    }
  }
  return Object.freeze({
    current,
    source: ticket.hash,
    field,
    pages,
    ...grant,
    section: Object.freeze({
      axis: axis === 0 ? 0 : 2,
      center,
      bed,
      top: Math.fround(bed + sitePathLiftM),
      lane: a.transverseLane,
      walk: pitch / 2 - a.transverseLane,
    } as const),
  });
}
