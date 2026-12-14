import { freezeData } from "@scenurgy/contracts";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import type { Cell, SiteRequest } from "../model";
import type { SiteFrontier, FrontierStation } from "../frontier";
import { curvature } from "../upland";
import type { RegionKit } from "./contracts";
import { bankCorners, stamp, tributaryDomain, type TributaryDomain } from "./tributary-domain";
import { permittedTributary, type TributaryRun } from "./tributary-grant";

/** @param raw - Authored or received local recipe, before any indexing.
 * @returns A bounded ordered course. No arbitrary feature, stage or
 * independent terrain override may be smuggled into a persisted run. */
export function tributaryShape(raw: unknown): raw is TributaryRun {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).length !== 3 ||
    !("catalog" in raw) ||
    typeof raw.catalog !== "string" ||
    !/^[a-f0-9]{64}$/.test(raw.catalog) ||
    !("port" in raw) ||
    typeof raw.port !== "string" ||
    raw.port.length > 64 ||
    !("cells" in raw) ||
    !Array.isArray(raw.cells) ||
    raw.cells.length < 7 ||
    raw.cells.length > 48
  )
    return false;
  for (const p of raw.cells)
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      ![p[0], p[1]].every(
        (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) <= 128,
      )
    )
      return false;
  return true;
}

/** @param d - Independent base field and authority. @param run - New recipe.
 * @returns A single measured set of altered stations. The receiver
 * cannot call a path scorer, selector or proposed sample callback.
 * The caller supplies only discrete steps; all heights are derived here. */
function project(d: TributaryDomain, run: TributaryRun) {
  const start = run.cells[0],
    first = run.cells[1],
    tip = run.cells.at(-1),
    n = run.cells.length - 1;
  if (!start || !first || !tip || run.port !== d.port.id || n >= d.bound) return;
  const right = d.lateral(first) - d.lateral(start),
    mouth = d.depth(start);
  if (
    Math.abs(right) !== 1 ||
    mouth < 8 ||
    mouth + 4 > d.bound ||
    (d.grant.bank !== "either" && right !== (d.grant.bank === "right" ? 1 : -1)) ||
    d.depth(tip) - mouth < 3 ||
    right * (d.lateral(tip) - d.lateral(start)) * d.pitch < d.grant.reachM ||
    d.rise > d.slope * d.pitch * (n - 1)
  )
    return;
  for (const i of [-1, 0, 1]) {
    const t = d.read(d.point(mouth + i, d.lateral(start)));
    if (!t?.water || t.road || t.bridge || t.excluded || t.port !== run.port || t.y !== d.port.y)
      return;
  }
  const cells = new Map<string, FrontierStation>();
  const wet = "spring:" + d.grant.river;
  for (let i = 1; i <= n; i++) {
    const a = run.cells[i - 1],
      b = run.cells[i];
    if (!a || !b) return;
    const across = right * (d.lateral(b) - d.lateral(a));
    const along = d.depth(b) - d.depth(a);
    if (across < 0 || along < 0 || across + along !== 1 || (i <= 2 && along !== 0)) return;
    const t = d.read(b);
    if (!d.withinBank(b) || !t || t.port || t.water || t.road || t.bridge || t.excluded) return;
    const y = i === n ? d.spring : d.port.y + d.rise * ((i - 1) / (n - 1));
    cells.set(stamp(b), { ...t, water: true, y, port: wet, rock: 0, vegetation: 0 });
  }
  // Prove a single four-connected confluence. The base port stays
  // unchanged. Only the first new station may face a previous wet arm,
  // and that joining lip carries exactly its prior hydraulic head.
  for (const [i, p] of run.cells.entries()) {
    if (!i) continue;
    d.work.spend(8);
    if (
      !bankCorners(p, (q) => {
        const t = d.read(q);
        if (!t || t.road || t.excluded || t.bridge) return false;
        if (!t.water) return !t.port;
        if (i !== 1 || t.port !== run.port || t.y !== d.port.y) return false;
        return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) === 2 || stamp(q) === stamp(start);
      })
    )
      return;
  }
  return cells;
}

/** @param d - Original unconstrained land and verified branch.
 * @param run - Discrete water-bearing stations. @param field - Validated overlay.
 * @param request - Independent physical relief range.
 * Raise a finite dry transition without elevating a road, another wet
 * side or an occupied neighbour. Contributions compete by max, not sum.
 * The outer three rows fade to untouched relief. */
function shoulders(
  d: TributaryDomain,
  run: TributaryRun,
  field: Map<string, FrontierStation>,
  request: SiteRequest,
) {
  const loss = curvature(request);
  const lifts = new Map<string, { t: FrontierStation; head: number }>();
  for (const p of run.cells.slice(1)) {
    const height = field.get(stamp(p))?.y;
    if (height === undefined) throw Error("Lost spring station");
    d.work.spend(49);
    for (let z = -3; z <= 3; z++)
      for (let x = -3; x <= 3; x++) {
        const q: Cell = [p[0] + x, p[1] + z],
          key = stamp(q);
        if (field.has(key)) continue;
        const t = d.read(q);
        if (!t || t.water || t.road || t.bridge || t.excluded || t.port) continue;
        const dx = Math.max(0, Math.abs(x) - 1),
          dz = Math.max(0, Math.abs(z) - 1);
        const r = dx * dx + dz * dz;
        const head =
          r === 0
            ? height + d.board
            : Math.max(0, Math.sqrt(height + d.board) - loss * r) ** 2 * Math.max(0, 1 - r / 6);
        if (head > (lifts.get(key)?.head ?? 0)) lifts.set(key, { t, head });
      }
  }
  // The licensed shoulder is a lower bound on elevation, not a
  // thickness of additional earth. Minimise every nonnegative lift
  // subject to that bound. Adding the two would pile a second ridge
  // on existing high banks and magnify native quantization at its toe.
  for (const [key, { t, head }] of lifts) if (t.y < head) field.set(key, { ...t, y: head });
}

/** Individual measured hydraulic section in signed station coordinates.
 * All water geometry is rebuilt independently, never sent in this grant. */
interface SpringSpan {
  /** False for the two already committed receiving spans. */ readonly branch: boolean;
  readonly a: Cell;
  readonly b: Cell;
  readonly first: number;
  readonly last: number;
}
const sections = new WeakMap<SiteFrontier, readonly SpringSpan[]>();
/** @param field - Reopened local issue.
 * @returns Both parent spans at the measured T and all tributary spans.
 * Identity deliberately cannot cross an archive, worker or shallow spread. */
export const springSections = (field: SiteFrontier) => sections.get(field);

/** @param request - Bound settlement demand.
 * @param source - Prior field reopened under the installed stock.
 * @param kit - Independently issued local signed authority.
 * @returns A sparse pure overlay. Invalid, contradictory and unlicensed
 * branches must refuse the whole projection, never fall back to a cut
 * on a different river or omit signed work from the restored world. */
export function readTributary(request: SiteRequest, source: SiteFrontier, kit: RegionKit) {
  const grant = permittedTributary(kit),
    run = source.plan.tributary;
  if (!grant || !tributaryShape(run) || run.catalog !== kit.metadata.lock) return;
  const d = tributaryDomain(request, source, grant, new SpatialBudget(80000));
  if (!d) return;
  const changes = project(d, run);
  if (!changes) return;
  shoulders(d, run, changes, request);
  for (const t of changes.values()) Object.freeze(t);
  const field: SiteFrontier = Object.freeze({
    ...source,
    ports: freezeData(structuredClone(source.ports)),
    sample(x: number, z: number) {
      return changes.get(stamp([x, z])) ?? source.sample(x, z);
    },
  });
  const spans: SpringSpan[] = [];
  const mouth = run.cells[0];
  if (!mouth) return;
  const { out } = d.port;
  // Verify in the final projection, not just the lifting inputs. A
  // protected low corner can otherwise remain an actual open spillway.
  for (let i = 1; i < run.cells.length; i++) {
    const a = run.cells[i - 1],
      b = run.cells[i];
    if (!a || !b) return;
    const first = field.sample(...a).y,
      last = field.sample(...b).y;
    if (
      !bankCorners(b, (q) => {
        const t = field.sample(...q);
        return t.water || t.y >= last + d.board;
      })
    )
      return;
    spans.push({ branch: true, a: [...a], b: [...b], first, last });
  }
  for (const sign of [-1, 1])
    spans.push({
      branch: false,
      a: [...mouth],
      b: [mouth[0] + sign * out[0], mouth[1] + sign * out[1]],
      first: d.port.y,
      last: d.port.y,
    });
  sections.set(field, freezeData(spans));
  return field;
}
