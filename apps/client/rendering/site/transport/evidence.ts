import { canonicalHash, freezeData, type DurableId } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  frontierSide,
  observeFrontierRoadMouth,
  siteFrontierVersion,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { geometryBytes } from "../../../compute/site/packet";
import { fingerprint } from "../display-hash";
import { frontierBasis } from "../frontier-basis";
import { readSiteSurfaces, sameSurvey } from "../physical-surfaces";
import { sheetHashes, splitRoadSheets } from "./streams";
import { observeRoadObstructions } from "./clearance";

/** One known physical owner, never an arbitrary loader or transfer. */
interface PageRead {
  /** Only a full published-group recovery needs private visual witnesses. */
  readonly display?: true;
  readonly frame: DurableId;
  readonly landId: DurableId;
  readonly cell: Cell;
  readonly port: string;
  readonly maxBytes: number;
  readonly signal: AbortSignal;
  /** Yield during bounded inspections and recheck both the writer and lifetime. */
  readonly pause: () => Promise<void>;
  /** Synchronous fence immediately after every other asynchronous step. */
  readonly check: () => void;
}
const rejected = (reason: "Frame" | "BudgetExceeded" | "Physical") => ({
  kind: "Rejected" as const,
  reason,
});

/** @param page - A complete near page. @param plan - Retained owner membership.
 * @returns Independent measured stock with no missing, corrupt or clipped faces.
 * @param operation - Checks the same observation after every cooperative yield.
 * A shared native reader, not the visual part name, grants rigid participation. */
async function surfaces(
  page: SiteGeometry,
  plan: Pick<SitePlan, "size" | "cellSize" | "placed">,
  operation: PageRead,
) {
  const measured = await readSiteSurfaces(page, plan, operation.signal, operation.pause);
  operation.check();
  const contact = measured?.contacts.find((c) => c.owner === null);
  if (!contact || !measured) return;
  const sheets = splitRoadSheets(page, contact);
  if (!sheets) return;
  return { measured, contact, sheets };
}

/** @param field - Exact verified Site and registered adjacent dry outlet.
 * @param installation - Trusted matching construction kit.
 * @param operation - Scoped page and aggregate read limits.
 * @returns A bounded pair of physical observations and their content digest.
 * No accepted measurement ever joins a render buffer to a borrowed contact,
 * and no inference is made about a turn between these road owners. */
export async function measureRoadSource(
  field: SiteFrontier,
  installation: SiteInstallation,
  operation: PageRead,
) {
  const { cell, port, maxBytes, pause, check, frame, landId } = operation;
  const plan = field.plan,
    basis = frontierBasis(plan, cell);
  // The present measurement requires the exact nominal page frame. A feeder
  // rephased by a fraction of a metre needs its native transform verified as
  // well before this source may stand in for it. Nonzero origins are ordinary.
  if (basis.shift[0] !== 0 || basis.shift[1] !== 0) return rejected("Frame");
  await pause();
  check();
  const old = buildSiteGeometry(
    plan,
    "near",
    0,
    plan.size,
    { firstSurface: 0, maxBytes },
    installation.stock,
  );
  const baseBytes = geometryBytes(old.batches);
  if (old.nextSurface !== undefined || baseBytes >= maxBytes) return rejected("BudgetExceeded");
  await pause();
  check();
  // This is a single 8x8 stock page with its fixed halo, not a range or
  // recursive load. Decline a partial owner instead of splitting the window.
  const page = buildFrontierBlock(field, cell).geometry;
  if (!page) return rejected("Physical");
  const bytes = baseBytes + geometryBytes(page.batches);
  if (page.nextSurface !== undefined || bytes > maxBytes) return rejected("BudgetExceeded");
  if (!verifyFrontierStock(field, cell, page) || !supportsFrontierArms(field, cell, page))
    return rejected("Physical");
  const plot = field.growth?.at(cell);
  const signed = await surfaces(
    page,
    { size: frontierSide, cellSize: plan.cellSize, placed: plot ? [plot.item] : [] },
    operation,
  );
  check();
  if (!signed) return rejected("Physical");
  // Observe only actual road contacts. Another solid at the same altitude,
  // or a strip of bare soil, cannot replace an omitted paving triangle.
  const mouth = observeFrontierRoadMouth(field, cell, port, page, {
    owner: null,
    ...signed.sheets.path.collision,
  });
  if (!mouth) return rejected("Physical");
  const retained = await surfaces(old, plan, operation);
  check();
  if (!retained || !sameSurvey(retained.measured, plan, old)) return rejected("Physical");
  if (
    (plan.feeders || plan.avenue || plan.blockStreets) &&
    (!supportsDryApproaches(field, old, retained.contact) ||
      !supportsDryApproaches(field, page, signed.contact, cell))
  )
    return rejected("Physical");

  const origin = Object.freeze(basis.origin);
  const [ground, path, exterior, road] = await Promise.all([
    sheetHashes(retained.sheets.ground),
    sheetHashes(retained.sheets.path),
    sheetHashes(signed.sheets.ground),
    sheetHashes(signed.sheets.path),
  ]);
  check();
  // The host reconstructs both pages from the pinned request and plan,
  // BEFORE reading a worker packet for display. Cover visible-only parts,
  // colors and normals as well as the narrower authority for support.
  // Never change the journal's original four-sheet evidence.
  const display = operation.display
    ? Object.freeze({ retained: await fingerprint(old), signed: await fingerprint(page) })
    : undefined;
  check();
  const evidence = await canonicalHash({
    release: siteFrontierVersion,
    siteFrame,
    frame,
    landId,
    origin,
    ground,
    path,
    exterior,
    road,
    mouth,
  });
  check();
  return {
    kind: "Measured" as const,
    origin,
    mouth: freezeData(mouth),
    evidence,
    // Keep only these existing digest strings for a later worker readback.
    // They are not new survey inputs; the v1 address above is unchanged.
    hashes: { retained: [ground, path], signed: [exterior, road], display } as const,
    bytes,
    // These conservative fresh envelopes have no place in the historical v1 survey digest.
    retained: {
      ...retained.sheets,
      obstructions: observeRoadObstructions(old, retained.measured.contacts, operation.signal),
    },
    signed: {
      ...signed.sheets,
      obstructions: observeRoadObstructions(page, signed.measured.contacts, operation.signal),
    },
  };
}
