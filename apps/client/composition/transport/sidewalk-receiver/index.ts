import { canonicalHash, freezeData, type Vec3 } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";
import {
  nativeGroundFixture,
  promenadeFrame,
  siteRoot,
  type Cell,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  densePageBytes,
  frontageGroupLimit,
  frontierDisplayKeyBytes,
  frontierSide,
  frontierOrigin,
  planSiteFrontier,
  supportsDryApproaches,
  verifyFrontierStock,
  visitPad,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { literalScale } from "@scenurgy/settlement-pack/transport/literal-exact";
import type { WorldJournal } from "@scenurgy/world";
import { frontierPacketBytes } from "../../../compute/site/packet";
import { readSiteSurfaces } from "../../../rendering/site/physical-surfaces";
import { siteForLock } from "../../site-installation";
import { fixtureProfile } from "./fixture";
import { commonWalk, measureExtraDryVerge, type ExtraDryVerge } from "./verge";
import {
  bandFrame,
  covered,
  emptySpace,
  outerEdge,
  matchingWalkContact,
  walkBand,
  type Rectangle,
  type WalkChart,
} from "./indexed";

/** Selection against the installed capabilities, with an optional exact type
 * pin. Width and setback are hard physical requirements; no paging origin
 * or renderer/Director name can mint a support point. */
export interface SidewalkFixtureDemand {
  readonly capability: string;
  readonly exactType?: string;
  readonly style?: SiteStyle;
  readonly seed: number;
  /** Required unobstructed walking strip normal to the lane, mm. */
  readonly clearWidthMm: number;
  readonly headroomMm: number;
  /** Empty space between the proposed fixture's actual low envelope and the
   * measured outer walkway edge, not the distance from a cell centre. */
  readonly edgeInsetMm: number;
  /** A separate verified off-path strip; omission retains the original paved pad rule. */
  readonly verge?: ExtraDryVerge;
}

/** A read-only station selection on one already issued street. */
export interface SidewalkAddress {
  readonly zone: string;
  readonly at: Cell;
  readonly side: "negative" | "positive";
}
const leases = new WeakMap<object, () => boolean>();

/** @param receiver - Opaque exact read issued in this realm. @returns Whether its
 * narrow read is still live. Copying a witness or an address gives no authority. */
export const sidewalkReceiverCurrent = (receiver: object) => leases.get(receiver)?.() === true;

/** @param journal - Original signed ordinary World, live or restored cold.
 * @param signal - Read lifetime. @returns A sparse independently authenticated station read;
 * neither plot creation, world mutation nor an exterior authority grant takes place. */
export async function openSidewalkRead(journal: WorldJournal, signal: AbortSignal) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  if (head.revision !== 1) return;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const kit = await siteForLock(head.catalog);
  const [root, other] = view.byType(siteRoot, undefined, 2);
  const terrain = root && view.asset(root.id);
  if (
    !terrain ||
    other ||
    terrain.recipe.catalog !== head.catalog ||
    root.status !== "live" ||
    journal.birthBatch(terrain.owner)?.revision !== 1 ||
    !current()
  )
    return;
  const { request, plan } = await restoreSite(journal, undefined, kit);
  if (!current()) return;
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || !current()) return;
  /** @param address - Exact signed station selection, no surface coordinates or pose.
   * @returns One bounded active receiver or unavailable physical evidence. */
  return async function read(address: SidewalkAddress) {
    if (!current()) return;
    const zone = address.zone,
      side: unknown = address.side;
    const at: Cell = [address.at[0], address.at[1]];
    if (
      (side !== "positive" && side !== "negative") ||
      !at.every((n) => Number.isSafeInteger(n) && Math.abs(n) < 2 ** 24)
    )
      return;
    const selected = plan.blockStreets?.filter((r) => r.zone === zone);
    const route = selected?.[0];
    const basis = promenadeFrame(route?.promenade);
    // The hub, transitions and flare/landing polygons have other occupants and
    // changing offsets. This edition observes only the single constant direction.
    if (
      !route ||
      selected.length !== 1 ||
      !basis ||
      at[basis.axis] < basis.first + 3 ||
      at[basis.axis] > basis.last - 3
    )
      return;
    const known = field.sample(...at);
    if (!known.road || known.port !== route.port || known.excluded || known.bridge || known.water)
      return;
    const page: Cell = [Math.floor(at[0] / frontierSide), Math.floor(at[1] / frontierSide)];
    const near = buildFrontierBlock(field, page).geometry;
    const far = buildFrontierBlock(field, page, "far").geometry;
    if (
      !near ||
      !far ||
      !verifyFrontierStock(field, page, near) ||
      !verifyFrontierStock(field, page, far)
    )
      return;
    const local = {
      placed: field.growth?.plots(page).map(({ item }) => item) ?? [],
      cellSize: plan.cellSize,
      size: frontierSide,
    };
    const native = await readSiteSurfaces(near, local, signal);
    const ground = native?.contacts.find(({ owner }) => owner === null);
    if (!native || !ground || !supportsDryApproaches(field, near, ground, page) || !current())
      return;
    const part = ["street", "promenade", ...at, "walk", side === "negative" ? 0 : 5].join(".");
    const y1 = walkBand(near, part),
      y2 = walkBand(far, part);
    if (!y1 || !y2 || y1.keys.size !== y2.keys.size || [...y1.keys].some((k) => !y2.keys.has(k)))
      return;
    const measured = matchingWalkContact(ground, y1.keys);
    if (!measured) return;
    const tangent =
      basis.axis === 0 ? ([basis.run, basis.rise] as const) : ([basis.rise, basis.run] as const);
    const chart: WalkChart = { tangent, scale: literalScale * Math.hypot(...tangent) };
    const first = bandFrame(y1.rows, chart),
      last = bandFrame(y2.rows, chart),
      solid = bandFrame(measured, chart);
    if (!first || !last || !solid || first.plane !== last.plane || first.plane !== solid.plane)
      return;
    // A versioned street can promise a specific clear width. Furnishings never
    // reinterpret it as merely a painted shoulder or narrow it to a caller's request.
    const authorWidth =
      "walkWidth" in route && typeof route.walkWidth === "number"
        ? Math.ceil(route.walkWidth * 1000)
        : 0;
    const outward = (side === "negative" ? -1 : 1) * (basis.axis === 0 ? 1 : -1);
    const [a, b] = chart.tangent,
      corner = a * a + b * b;
    const turn = -Math.atan2(b, a);
    const minWidth = (n: number, lo: number, hi: number) =>
      Number.isSafeInteger(n) && n >= lo && n <= hi;
    const pageRadius = (plan.cellSize * frontierSide) / 2;
    const identities = {
      world: head.world,
      timeline: head.timeline,
      revision: head.revision,
      catalog: head.catalog,
      terrain: terrain.owner,
      recipe: terrain.recipe.digest,
      page,
      pageOrigin: frontierOrigin(plan, page),
      zone,
      station: at,
      side,
    } as const;
    const receipt = await canonicalHash({
      policy: "site-indexed-walk-fixture/1",
      identities,
      band: [...y1.keys].sort(),
    });
    if (!current()) return;
    // Read-only observers can inspect occupied pages. A writer must first hold an
    // empty signed stock slot outside the original retained survey and also pay
    // for both materializations against the existing page allowance.
    // A partial boundary page can omit retained Site stock from its drawn
    // exterior payload. It never grants a new occupancy slot.
    const fullyExterior = page.some(
      (n) => (n + 1) * frontierSide <= 0 || n * frontierSide >= plan.size,
    );
    const pageBytes =
      field.growth !== undefined &&
      !local.placed.length &&
      !near.owners.length &&
      !far.owners.length &&
      fullyExterior
        ? Math.max(frontierPacketBytes(near), frontierPacketBytes(far)) +
          frontierDisplayKeyBytes(near) +
          native.contacts.reduce(
            (n, contact) => n + contact.positions.byteLength + contact.indices.byteLength,
            0,
          )
        : densePageBytes;
    const world = (u: number, v: number): Cell => [
      (a * u - b * v) / corner / literalScale,
      (b * u + a * v) / corner / literalScale,
    ];
    const prism = (r: Rectangle, bottom: number, top: number) => {
      const points = [world(r.x0, r.z0), world(r.x0, r.z1), world(r.x1, r.z0), world(r.x1, r.z1)];
      return {
        min: [
          Math.min(...points.map(([x]) => x)),
          bottom,
          Math.min(...points.map(([, z]) => z)),
        ] as Vec3,
        max: [
          Math.max(...points.map(([x]) => x)),
          top,
          Math.max(...points.map(([, z]) => z)),
        ] as Vec3,
      };
    };
    const receiver = Object.freeze({
      source: freezeData({ ...identities, receipt }),
      /** This known page has at most one additional owner; no free slot is
       * inferred from merely observing a clear patch of paving. */
      freePageBytes: Math.max(0, densePageBytes - pageBytes),
      signedOwners: plan.districts?.length ?? 0,
      zoneOwners: plan.districts?.filter((plot) => plot.zone === zone).length ?? 0,
      zoneLimit: frontageGroupLimit,
      /**
       * @param input - Bounded independent fixture and walking-space demand.
       * @returns At most one scoped spot with the actual near/far stock. It cannot
       * place a body, change the existing sidewalk, or reserve any World area.
       */
      measure(input: SidewalkFixtureDemand) {
        if (
          !current() ||
          !minWidth(input.clearWidthMm, 750, 3500) ||
          !minWidth(input.headroomMm, 1800, 3000) ||
          !minWidth(input.edgeInsetMm, 5, 600) ||
          !Number.isSafeInteger(input.seed)
        )
          return;
        const offers = kit.stock.rows.filter(
          (r) =>
            !r.water &&
            (!input.exactType || r.type === input.exactType) &&
            kit.metadata.isSubtype(r.type, input.capability) &&
            nativeGroundFixture(r),
        );
        if (!offers.length || offers.length > 16) return;
        const view = [near.batches, far.batches, native.contacts];
        for (const offer of offers) {
          if (!current()) return;
          const read = nativeGroundFixture(offer);
          if (!read) continue;
          const nearFixture = read(input.style ?? plan.style, input.seed, 1);
          const farFixture = read(input.style ?? plan.style, input.seed, 2);
          const profile = fixtureProfile(nearFixture, farFixture, input.headroomMm / 1000);
          if (!profile) continue;
          if (input.verge) {
            // The extra strip is not a way to procure a wider paved walk.
            // Its required width is the exact existing signed value.
            const commissioned = route.walkWidth;
            if (
              commissioned === undefined ||
              input.clearWidthMm / 1000 > commissioned ||
              !kit.urbanWalks ||
              plan.districts?.some(
                ({ item, front }) =>
                  (front[0] === at[0] && front[1] === at[1]) ||
                  !visitPad(item, (x, z) => x !== at[0] || z !== at[1]),
              )
            )
              return;
            const tag = ["street", "promenade", ...at].join(".");
            // A constant-width oblique band can cross a lateral cell boundary.
            // The read may use adjacent transverse facets, but never an adjacent
            // page, another port or a new owner slot.
            const activeTags: string[] = [],
              oppositeTags: string[] = [];
            for (const d of [-1, 0, 1]) {
              const x = at[0] + (basis.axis === 1 ? d : 0),
                z = at[1] + (basis.axis === 0 ? d : 0);
              const cell = field.sample(x, z);
              if (
                Math.floor(x / frontierSide) !== page[0] ||
                Math.floor(z / frontierSide) !== page[1] ||
                !cell.road ||
                cell.port !== route.port ||
                cell.excluded ||
                cell.bridge ||
                cell.water
              )
                continue;
              const prefix = ["street", "promenade", x, z, "walk"].join(".");
              activeTags.push(prefix + (side === "negative" ? ".0" : ".5"));
              oppositeTags.push(prefix + (side === "negative" ? ".5" : ".0"));
            }
            const here = commonWalk(near, far, ground, activeTags, chart);
            const opposite = commonWalk(near, far, ground, oppositeTags, chart);
            if (!here || !opposite) return;
            const widthM = commissioned;
            const centre: Cell = [
              (at[0] - page[0] * frontierSide + 0.5 - frontierSide / 2) * plan.cellSize,
              (at[1] - page[1] * frontierSide + 0.5 - frontierSide / 2) * plan.cellSize,
            ];
            const physical = measureExtraDryVerge({
              near,
              far,
              ground,
              volumes: view,
              chart,
              here,
              opposite,
              cellCentre: centre,
              cellSize: plan.cellSize,
              tag,
              profile,
              requested: input.verge,
              outward,
              headroomMm: input.headroomMm,
              edgeInsetMm: input.edgeInsetMm,
              clearWidthM: widthM,
              signal,
            });
            if (!physical) continue;
            const {
              u,
              v,
              posePlane,
              housing,
              occupiedHeight,
              opposite: oppositePassage,
              passage,
              evidence,
            } = physical;
            // One station can touch the edge of its page. The supporting
            // author and every visible component must stay in the same owner census.
            const band = prism(
              evidence.band,
              posePlane / literalScale,
              occupiedHeight / literalScale,
            );
            if (
              [band.min, band.max].some(
                ([x, , z]) => Math.max(Math.abs(x), Math.abs(z)) >= pageRadius - plan.cellSize / 2,
              )
            )
              continue;
            const [x, z] = world(u, v),
              y = posePlane / literalScale;
            const boxFor = ({ box, plane }: typeof evidence.primary) =>
              prism(box, plane / literalScale, plane / literalScale + input.headroomMm / 1000);
            const pose: LocalPose = {
              position: [x, y, z],
              rotation: [0, Math.sin(turn / 2), 0, Math.cos(turn / 2)],
            };
            const feet = profile.feet.map(({ id, local }) => {
              const [a, b] = world(u + chart.scale * local[0], v + chart.scale * local[2]);
              return { id, point: [a, y, b] as Vec3 };
            });
            return {
              frame: terrain.frame,
              provider: offer.provider,
              output: offer.type,
              pose,
              feet,
              widthM,
              passage,
              headroomM: input.headroomMm / 1000,
              native: { near: nearFixture, far: farFixture },
              source: receiver.source,
              occupied: prism(
                housing,
                y + profile.full.min[1] - 0.002,
                occupiedHeight / literalScale,
              ),
              clearance: boxFor(evidence.primary),
              oppositeClearance: boxFor(evidence.opposite),
              oppositePassage,
              vergeEvidence: evidence,
              vergeBounds: band,
            };
          }
          // Centre the longitudinal rectangle within the known indexed band.
          // Its lateral datum is the witnessed outside of the paved surface.
          // Coordinates here are integer-chart ticks, never distant Float32 world values.
          const { low, full, feet } = profile,
            step = chart.scale,
            inset = input.edgeInsetMm / 1000;
          const u = (first.x0 + first.x1) / 2 - ((low.min[0] + low.max[0]) * step) / 2;
          const x0 = Math.floor(u + step * (low.min[0] - 0.002));
          const x1 = Math.ceil(u + step * (low.max[0] + 0.002));
          const edge = outerEdge(first, x0, x1, outward);
          if (edge === undefined) continue;
          const v =
            outward > 0 ? edge - step * (low.max[2] + inset) : edge - step * (low.min[2] - inset);
          const pad: Rectangle = {
            x0,
            x1,
            z0: Math.floor(v + step * (low.min[2] - 0.002)),
            z1: Math.ceil(v + step * (low.max[2] + 0.002)),
          };
          const requiredWidthMm = Math.max(input.clearWidthMm, authorWidth);
          const width = Math.ceil((step * requiredWidthMm) / 1000),
            gap = Math.ceil(step / 100);
          const clear: Rectangle =
            outward > 0
              ? { ...pad, z0: pad.z0 - gap - width, z1: pad.z0 - gap }
              : { ...pad, z0: pad.z1 + gap, z1: pad.z1 + gap + width };
          const cover = [first, last, solid].every(
            (layer) => covered(layer, pad) && covered(layer, clear),
          );
          if (!cover) continue;
          const canopy: Rectangle = {
            x0: Math.floor(u + step * (full.min[0] - 0.002)),
            x1: Math.ceil(u + step * (full.max[0] + 0.002)),
            z0: Math.floor(v + step * (full.min[2] - 0.002)),
            z1: Math.ceil(v + step * (full.max[2] + 0.002)),
          };
          // This proof observes one page only. Refuse a canopied fixture
          // crossing into a neighboring owner inventory or a page seam.
          if (
            [
              world(canopy.x0, canopy.z0),
              world(canopy.x1, canopy.z0),
              world(canopy.x0, canopy.z1),
              world(canopy.x1, canopy.z1),
            ].some(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) >= pageRadius - plan.cellSize / 2)
          )
            continue;
          const head = Math.ceil(first.plane + (input.headroomMm * literalScale) / 1000);
          const highest = Math.ceil(
            first.plane + full.max[1] * literalScale + 0.002 * literalScale,
          );
          if (
            !view.every(
              (layer) =>
                emptySpace(layer, chart, clear, first.plane, head, signal) &&
                emptySpace(layer, chart, canopy, first.plane, highest, signal),
            )
          )
            continue;
          const [x, z] = world(u, v),
            y = first.plane / literalScale;
          const pose: LocalPose = {
            position: [x, y, z],
            rotation: [0, Math.sin(turn / 2), 0, Math.cos(turn / 2)],
          };
          const feetOn: readonly { readonly id: string; readonly point: Vec3 }[] = feet.map(
            ({ id, local }) => {
              const [x, z] = world(u + step * local[0], v + step * local[2]);
              return { id, point: [x, y, z] };
            },
          );
          const [p, q] = [
            world(clear.x0, (clear.z0 + clear.z1) / 2),
            world(clear.x1, (clear.z0 + clear.z1) / 2),
          ];
          const passage: readonly [Vec3, Vec3] = [
            [p[0], y, p[1]],
            [q[0], y, q[1]],
          ];
          return {
            frame: terrain.frame,
            provider: offer.provider,
            output: offer.type,
            pose,
            feet: feetOn,
            widthM: requiredWidthMm / 1000,
            passage,
            headroomM: input.headroomMm / 1000,
            native: { near: nearFixture, far: farFixture },
            occupied: prism(canopy, y + full.min[1] - 0.002, highest / literalScale),
            clearance: prism(clear, y, head / literalScale),
            source: receiver.source,
          };
        }
        return undefined;
      },
    });
    leases.set(receiver, current);
    return receiver;
  };
}

type SignedReader = NonNullable<Awaited<ReturnType<typeof openSidewalkRead>>>;
type SignedReceiver = NonNullable<Awaited<ReturnType<SignedReader>>>;
/** One measured physical candidate; a receiver is not an occupancy or write grant. */
export type SidewalkMeasurement = NonNullable<ReturnType<SignedReceiver["measure"]>>;
